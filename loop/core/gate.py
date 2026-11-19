#!/usr/bin/env python3
"""Loop gate: stops the agent skipping loop steps. It never stands in the user's way. Not a security boundary.

Checks only: required skills were called or loaded, check commands exited 0, the findings ledger has no open
rows, a commit exists before the click-through, every `git commit` follows a call of the commit skill, the user
approved, and main is merged before the first Build and before the PR. A skip or approval counts only when its quote appears in a message the user typed.
"""
import argparse
import fcntl
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import tempfile
import time

PHASES = ('plan', 'build', 'check', 'clickthrough', 'approved', 'done')
# Messages the harness sends on an agent's behalf arrive as prompts too. They carry no word from the user,
# so without this an agent's report saying "skip" could be quoted as the user's own request.
NOT_TYPED = re.compile(r'\s*(<(task-notification|agent-message|teammate-message|system-reminder|'
                       r'local-command-stdout|local-command-caveat)\b|Another Claude session sent a message)')
PR_CREATE = re.compile(r'\b(gh|glab)\s+(pr|mr)\s+create\b')
# `git commit`, also with options in between (git -C dir commit, git -c k=v commit).
GIT_COMMIT = re.compile(r'\bgit\b(?:\s+(?:-C\s+\S+|-c\s+\S+|--[\w-]+(?:=\S+)?))*\s+commit(?![\w-])')
# The commit skill must have been called this recently, so each batch of commits goes through it again.
COMMIT_SKILL_SECONDS = 20 * 60
KEEP_PROMPTS = 30


class Deny(Exception):
    """The only error a hook may turn into a blocked tool call: opening a PR too early, or committing without the commit skill."""


def run(args, cwd, timeout=60, **options):
    options.setdefault('stdout', subprocess.PIPE)
    options.setdefault('stderr', subprocess.PIPE)
    child = subprocess.Popen(args, cwd=cwd, text=True, start_new_session=True, **options)
    try:
        out, err = child.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(child.pid, signal.SIGKILL)
        child.communicate()
        raise
    return subprocess.CompletedProcess(args, child.returncode, out, err)


def project(cwd=None):
    """Return the opted-in project root (holds .loop/config.json), or None. A worktree inherits its main copy's config."""
    p = Path(cwd or Path.cwd()).resolve()
    for root in (p, *p.parents):
        if (root / '.loop/config.json').is_file():
            return root
        if (root / '.git').exists():
            common = run(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], root).stdout.strip()
            shared = Path(common).parent / '.loop/config.json' if common else None
            if shared and shared.is_file() and Path(common) != root / '.git':
                (root / '.loop').mkdir(exist_ok=True)
                (root / '.loop/config.json').write_text(shared.read_text())
                return root
            return None
    return None


def read_json(path, default):
    return json.loads(path.read_text()) if path.exists() else default


def save(path, value):
    fd, name = tempfile.mkstemp(dir=path.parent, prefix='.state-')
    with os.fdopen(fd, 'w') as out:
        json.dump(value, out, indent=2)
    os.replace(name, path)


def short(name):
    return name.split(':')[-1].casefold()


def norm(text):
    return ' '.join(text.casefold().split())


class Gate:
    def __init__(self, root):
        self.root = root
        self.cfg = read_json(root / '.loop/config.json', {})
        if self.cfg.get('version') != 2:
            raise ValueError('.loop/config.json must be version 2 (see ~/.agents/loop/loop-setup/SKILL.md)')
        self.path = root / '.loop/state.json'
        self.state = read_json(self.path, {})
        if self.state.get('phase') not in (None, *PHASES):
            self.state = {'prompts': self.state.get('prompts', [])}  # an old-format run: start clean

    def git(self, *args):
        p = run(['git', *args], self.root)
        if p.returncode:
            raise ValueError(p.stderr.strip() or 'git failed')
        return p.stdout.strip()

    def active(self):
        if self.state.get('phase') in (None, 'done'):
            raise ValueError('no active run: gate.py begin NAME --lane full|light')

    def is_ui(self):
        if self.state.get('ui'):
            return True
        changed = self.changed(self.state['start'])
        return any(n.startswith(p.rstrip('/') + '/') for n in changed for p in self.cfg.get('ui_paths', []))

    def changed(self, rev):
        """Return paths that differ from rev, untracked ones included."""
        names = self.git('diff', '--name-only', '-z', rev).split('\0')
        names += self.git('ls-files', '-z', '--others', '--exclude-standard').split('\0')
        return [n for n in names if n]

    def required(self, step):
        """Return the skills the current lane needs for a step (plan, build, check, commit, pr)."""
        lane = self.state.get('lane', 'full')
        names = list(self.cfg.get('skills', {}).get(lane, {}).get(step, []))
        if self.is_ui():
            names += self.cfg.get('ui_skills', {}).get(lane, {}).get(step, [])
        return list(dict.fromkeys(names))

    def skipped(self, name):
        return short(name) in self.state.get('skipped', {})

    def require_skills(self, step):
        loaded = self.state.get('loaded', {})
        missing = [n for n in self.required(step) if short(n) not in loaded and not self.skipped(n)]
        if missing:
            raise ValueError(f'call the {step} skills first: ' + ', '.join(missing))

    def typed(self, quote):
        """Return True when quote is the user's whole message, or 2+ words from one. Agent reports never count."""
        q = norm(quote)
        prompts = [norm(p) for p in self.state.get('prompts', [])]
        return bool(q) and any(q == p or (len(q.split()) >= 2 and q in p) for p in prompts)

    def require_main_merged(self, when):
        base = self.cfg.get('base', 'main')
        if run(['git', 'fetch', 'origin', base], self.root).returncode:
            raise ValueError('git fetch origin ' + base + ' failed')
        if run(['git', 'merge-base', '--is-ancestor', 'origin/' + base, 'HEAD'], self.root).returncode:
            raise ValueError(f'merge origin/{base} into this branch {when}')

    def resolve_skill(self, name):
        explicit = self.cfg.get('skill_paths', {}).get(name)
        home = Path.home()
        candidates = [Path(explicit).expanduser() / 'SKILL.md'] if explicit else []
        for base in (home / '.agents/skills', home / '.claude/skills', home / '.codex/skills'):
            candidates.append(base / name.split(':')[-1] / 'SKILL.md')
        for base in (home / '.claude/plugins/cache', home / '.codex/plugins/cache'):
            candidates += sorted(base.glob('**/skills/**/' + name.split(':')[-1] + '/SKILL.md'))
        for p in candidates:
            if p.is_file():
                return p
        raise ValueError('skill not found; add it to skill_paths in .loop/config.json: ' + name)

    def note_load(self, name, how):
        self.state.setdefault('loaded', {})[short(name)] = {'how': how, 'phase': self.state.get('phase'), 'time': time.time()}

    # --- commands -------------------------------------------------------------------------------------

    def begin(self, name, lane, ui, spec, planned=None):
        if self.state.get('phase') not in (None, 'done'):
            raise ValueError('one run at a time: finish or cancel ' + self.state['name'])
        if planned and not self.typed(planned):
            raise ValueError('that quote is not in a message the user typed; only the user can start a queued story')
        head = self.git('rev-parse', 'HEAD')
        self.state = {'name': name, 'lane': lane, 'ui': ui, 'spec': spec, 'phase': 'plan', 'start': head,
                      'round_start': head, 'loaded': {}, 'skipped': {}, 'prompts': self.state.get('prompts', [])}
        if planned:
            # A queued story (loop.md "Queue") was planned and approved in an earlier session, so its
            # plan skills count as done. Without this, advance build would ask for them again.
            for n in self.required('plan'):
                self.note_load(n, 'queued plan')
        print(f'Run "{name}" started in the {lane} lane. Plan, then: gate.py advance build')

    def advance(self, phase):
        self.active()
        previous = {'build': 'plan', 'check': 'build'}[phase]
        if self.state['phase'] != previous:
            raise ValueError(f'advance {phase} needs phase {previous} (now {self.state["phase"]})')
        self.require_skills(previous)
        if phase == 'build':
            if self.state['lane'] == 'full':
                spec = self.root / (self.state.get('spec') or '__none__')
                if not spec.is_file():
                    raise ValueError('the Full lane needs a spec: gate.py spec PATH')
            if not self.state.get('main_synced') and not self.skipped('main-sync'):
                self.require_main_merged('before the first Build (git fetch origin && git merge origin/<base>)')
            self.state['main_synced'] = True
            base = self.cfg.get('base', 'main')
            self.state['base'] = self.git('merge-base', 'origin/' + base, 'HEAD')
        self.state['phase'] = phase
        print('Phase: ' + phase)

    def check(self):
        self.active()
        if self.state['phase'] != 'check':
            raise ValueError('run checks in the check phase: gate.py advance check')
        changed = self.changed(self.state.get('base') or self.state['start'])
        results = {}
        with (self.root / '.loop/checks.log').open('w') as log:
            for command in self.cfg.get('check', []):
                d = package_dir(command)
                # Only packages that changed since the run's base; CI still runs everything on push.
                if d and not self.cfg.get('check_all') and not any(n.startswith(d + '/') for n in changed):
                    log.write(f'$ {command}\nskipped: nothing changed under {d}\n')
                    results[command] = 'SKIPPED'
                    continue
                log.write(f'$ {command}\n')
                log.flush()
                try:
                    code = run(command, self.root, timeout=int(self.cfg.get('check_timeout', 600)),
                               shell=True, stdout=log, stderr=log).returncode
                except subprocess.TimeoutExpired:
                    code = 'TIMEOUT'
                log.write(f'\nexit: {code}\n')
                results[command] = 'PASS' if code == 0 else 'FAIL'
                print(results[command], command)
        passed = 'FAIL' not in results.values()
        self.state['checks'] = {'passed': passed, 'time': time.time(), 'results': results}
        print('Checks ' + ('PASS' if passed else 'FAIL') + '; log: .loop/checks.log')
        return passed

    def ready(self, ledger):
        self.active()
        if self.state['phase'] != 'check':
            raise ValueError('ready needs the check phase')
        self.require_skills('check')
        self.require_skills('commit')
        if not self.state.get('checks', {}).get('passed') and not self.skipped('checks'):
            raise ValueError('checks must pass first: gate.py check')
        if not self.skipped('ledger'):
            open_rows = open_ledger_rows(Path(ledger).expanduser())
            if open_rows:
                raise ValueError(f'{len(open_rows)} open ledger rows; fix or park each: ' + ' | '.join(open_rows[:3]))
        if self.git('rev-parse', 'HEAD') == self.state['round_start'] and not self.skipped('commit'):
            raise ValueError('commit the checked work before the click-through (commit skill)')
        self.state['phase'] = 'clickthrough'
        print('Click-through ready. Give the user the tour and stop.')

    def skip(self, step, quote):
        self.active()
        if not self.typed(quote):
            raise ValueError('that quote is not in a message the user typed; only the user can skip a step')
        self.state.setdefault('skipped', {})[short(step)] = {'quote': quote[:300], 'phase': self.state['phase'], 'time': time.time()}
        print(f'Skipped {step} (user: "{quote[:80]}")')

    def approve(self, quote):
        self.active()
        if not self.typed(quote):
            raise ValueError('that quote is not in a message the user typed; only the user can approve')
        self.state.update(phase='approved', approval={'quote': quote[:300], 'time': time.time()})
        print('Approved by the user: commit and PR are open.')

    def feedback(self, text, lane):
        self.active()
        head = self.git('rev-parse', 'HEAD')
        plan = {short(n) for ln in ('full', 'light') for n in self.cfg.get('skills', {}).get(ln, {}).get('plan', []) +
                self.cfg.get('ui_skills', {}).get(ln, {}).get('plan', [])}
        # Feedback restarts Build and Check: their skills are called again and old skips lapse; plan skills carry over.
        self.state['loaded'] = {k: v for k, v in self.state.get('loaded', {}).items() if k in plan}
        for key in ('checks', 'approval', 'skipped'):
            self.state.pop(key, None)
        self.state.update(phase='plan', lane=lane or self.state['lane'], round_start=head, feedback=text[:500])
        print(f'Feedback recorded ({self.state["lane"]} lane). No planning needed? gate.py advance build')

    def finish(self, url):
        self.active()
        if self.state['phase'] != 'approved':
            raise ValueError('finish needs the user\'s approval first')
        if not re.search(r'https://\S+/(pull|merge_requests)/\d+', url):
            raise ValueError('give the real PR URL')
        self.state.update(phase='done', pr=url)
        print('Done: ' + url)


def package_dir(command):
    """Return the dir a check command first cds into, or None when it runs from the repo root."""
    m = re.match(r'\s*cd\s+([\w./-]+)\s*&&', command)
    d = os.path.normpath(m.group(1)) if m else '.'
    return None if d == '.' or d.startswith('..') or os.path.isabs(d) else d


def open_ledger_rows(path):
    """Return the ledger's table rows whose status cell says open. The ledger is a markdown table with a Status column."""
    if not path.is_file():
        raise ValueError('ledger file not found: ' + str(path))
    rows = [ln for ln in path.read_text().splitlines() if ln.strip().startswith('|')]
    if not rows:
        raise ValueError('the ledger has no table rows')
    header = [c.strip().casefold() for c in rows[0].strip().strip('|').split('|')]
    if 'status' not in header:
        raise ValueError('the ledger table needs a Status column (fixed, parked or open)')
    i = header.index('status')
    cells = [[c.strip() for c in r.strip().strip('|').split('|')] for r in rows[2:]]
    return [' '.join(c)[:120] for c in cells if len(c) > i and c[i].casefold() not in ('fixed', 'parked')]


def hook(g, data):
    event = data.get('hook_event_name', '')
    inp = data.get('tool_input') or {}
    if isinstance(inp, str):
        inp = {'command': inp}
    if event == 'UserPromptSubmit':
        prompt = data.get('prompt', '')
        if prompt.strip() and not NOT_TYPED.match(prompt):
            g.state['prompts'] = (g.state.get('prompts', []) + [prompt[:20000]])[-KEEP_PROMPTS:]
        return None
    running = g.state.get('phase') not in (None, 'done') and not g.state.get('blocker')
    if not running:
        return None
    if event == 'SessionStart':
        return (f'Active loop run "{g.state["name"]}": {g.state["lane"]} lane, phase {g.state["phase"]}. Read '
                f'~/.agents/loop/loop.md and {g.cfg.get("instruction_file", "CLAUDE.local.md")}. Ordinary tasks stay outside it.')
    if event == 'PreToolUse':
        command = inp.get('command') or inp.get('cmd') or ''
        if isinstance(command, list):
            command = ' '.join(command)
        if GIT_COMMIT.search(command) and not g.skipped('commit'):
            called = g.state.get('loaded', {}).get('commit', {})
            if called.get('how') != 'called' or time.time() - called.get('time', 0) > COMMIT_SKILL_SECONDS:
                raise Deny('commit with the commit skill: call it first (Skill tool, skill "commit"), then commit as it says. '
                           'It must have been called in the last 20 minutes, so call it again for each new batch of commits')
        if PR_CREATE.search(command):
            try:
                if g.state['phase'] != 'approved':
                    raise ValueError('a PR needs the user\'s approval: gate.py approve --quote "<their words>"')
                g.require_skills('pr')
                g.require_main_merged('before the PR, resolve conflicts and rerun the affected tests')
            except ValueError as error:
                raise Deny(str(error))
        return None
    if event == 'PostToolUse':
        response = data.get('tool_response')
        if isinstance(response, dict) and (response.get('is_error') or response.get('isError')):
            return None
        tool = data.get('tool_name', '')
        if tool == 'Skill' and inp.get('skill'):
            g.note_load(inp['skill'], 'called')
        filename = inp.get('file_path') or inp.get('path')
        if filename and tool.lower() in ('read', 'read_file') and Path(filename).name == 'SKILL.md':
            g.note_load(Path(filename).parent.name, 'file read')
    return None


def emit(event, error=None, message=None):
    if error and event == 'PreToolUse':
        out = {'hookSpecificOutput': {'hookEventName': event, 'permissionDecision': 'deny', 'permissionDecisionReason': error}}
    elif error:
        out = {'systemMessage': error}
    elif message and event in ('SessionStart', 'UserPromptSubmit'):
        out = {'hookSpecificOutput': {'hookEventName': event, 'additionalContext': message}}
    elif message:
        out = {'systemMessage': message}
    else:
        out = {}
    print(json.dumps(out))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    p = sub.add_parser('begin'); p.add_argument('name'); p.add_argument('--lane', choices=('full', 'light'), required=True)
    p.add_argument('--ui', action='store_true'); p.add_argument('--spec'); p.add_argument('--planned', metavar='QUOTE')
    p = sub.add_parser('lane'); p.add_argument('lane', choices=('full', 'light'))
    p = sub.add_parser('spec'); p.add_argument('path')
    p = sub.add_parser('load'); p.add_argument('skill')
    p = sub.add_parser('advance'); p.add_argument('phase', choices=('build', 'check'))
    sub.add_parser('check')
    p = sub.add_parser('ready'); p.add_argument('--ledger', required=True)
    p = sub.add_parser('skip'); p.add_argument('step'); p.add_argument('--quote', required=True)
    p = sub.add_parser('approve'); p.add_argument('--quote', required=True)
    p = sub.add_parser('feedback'); p.add_argument('text'); p.add_argument('--lane', choices=('full', 'light'))
    p = sub.add_parser('finish'); p.add_argument('--pr', required=True)
    p = sub.add_parser('wait'); p.add_argument('reason')
    sub.add_parser('resume'); sub.add_parser('cancel'); sub.add_parser('status')
    p = sub.add_parser('hook'); p.add_argument('--client', choices=('claude', 'codex'), default='claude')
    args = parser.parse_args()

    if args.command == 'hook':
        return run_hook()
    root = project()
    if not root:
        parser.error('no opted-in project (.loop/config.json) here')
    with (root / '.loop/lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            g = Gate(root)
            c = args.command
            if c == 'begin': g.begin(args.name, args.lane, args.ui, args.spec, args.planned)
            elif c == 'lane': g.active(); g.state['lane'] = args.lane; print('Lane: ' + args.lane)
            elif c == 'spec': g.active(); g.state['spec'] = args.path; print('Spec: ' + args.path)
            elif c == 'load':
                g.active(); path = g.resolve_skill(args.skill)
                print(path.read_text()); print('\n[loop: loaded from file, not a native skill call]')
                g.note_load(args.skill, 'file load')
            elif c == 'advance': g.advance(args.phase)
            elif c == 'check':
                if not g.check():
                    save(g.path, g.state); sys.exit(1)
            elif c == 'ready': g.ready(args.ledger)
            elif c == 'skip': g.skip(args.step, args.quote)
            elif c == 'approve': g.approve(args.quote)
            elif c == 'feedback': g.feedback(args.text, args.lane)
            elif c == 'finish': g.finish(args.pr)
            elif c == 'wait': g.active(); g.state['blocker'] = args.reason; print('Paused: ' + args.reason)
            elif c == 'resume': g.active(); g.state.pop('blocker', None); print('Resumed')
            elif c == 'cancel': g.active(); g.state['phase'] = 'done'; g.state['cancelled'] = True; print('Run cancelled')
            elif c == 'status':
                view = {k: v for k, v in g.state.items() if k != 'prompts'}
                view['typed_prompts_kept'] = len(g.state.get('prompts', []))
                if g.state.get('phase') not in (None, 'done'):
                    view['needs'] = {s: [n for n in g.required(s) if short(n) not in g.state.get('loaded', {}) and not g.skipped(n)]
                                     for s in ('plan', 'build', 'check', 'commit', 'pr')}
                print(json.dumps(view, indent=2)); return
            save(g.path, g.state)
        except ValueError as error:
            print('gate: ' + str(error), file=sys.stderr)
            sys.exit(1)


def run_hook():
    """Handle one hook event. Only Deny blocks a tool call; any other gate error lets the call through,
    so a gate bug or an old config can never lock the agent out of its own tools."""
    event, message = '', None
    try:
        data = json.load(sys.stdin)
        event = data.get('hook_event_name', '')
        root = project(data.get('cwd'))
        if not root or read_json(root / '.loop/config.json', {}).get('version') != 2:
            return emit(event)
        with (root / '.loop/lock').open('a') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            g = Gate(root)
            try:
                message = hook(g, data)
            finally:
                save(g.path, g.state)
    except Deny as error:
        return emit(event, error='Loop gate: ' + str(error))
    except Exception as error:
        return emit(event, message='Loop gate error (ignored, nothing blocked): ' + str(error)[:300])
    emit(event, message=message)


if __name__ == '__main__':
    main()
