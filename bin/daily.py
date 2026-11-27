#!/usr/bin/env python3
"""Daily job: pull skill updates from their source repos, then commit and push.

  daily.py              run once (does nothing if today's run already finished)
  daily.py --force      run now and re-check every source
  daily.py --install    schedule it on macOS: 10:00 daily, plus at login
  daily.py --uninstall  remove the schedule

Where each downloaded skill comes from is in bin/skill-sources.json. A skill is
left alone, and you get a notification, if upstream removed or renamed it, turned
it into a pointer, or you edited your copy. Upstream files are only copied, never run.
"""
import glob, hashlib, json, os, plistlib, re, shutil, subprocess, sys, tempfile, time
from datetime import date, datetime

HOME = os.path.expanduser('~')
REPO = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))
SOURCES = f'{REPO}/bin/skill-sources.json'
STATE = f'{HOME}/.agents/workflow-update-state.json'  # per machine, so never committed
LOG = f'{HOME}/.agents/workflow-update.log'
LABEL = 'com.workflow.daily-update'
SKIP = {'.git', '.DS_Store', '__pycache__', 'node_modules'}
KEEP = ('LICENSE', 'agent-native-skill.json')  # files we or an installer added; upstream wins if it has them
# What sync.py and your own edits change. skills/_new waits for you: a new skill may be private.
SYNCED = ['skills', 'loop', 'CLAUDE.global.md', ':(exclude)skills/_new']
SECRET = re.compile(
    r'sk-(ant-|proj-)?[A-Za-z0-9_-]{32,}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_\w{60,}'
    r'|AKIA(?!IOSFODNN7EXAMPLE)[0-9A-Z]{16}|AIza[\w-]{35}|-----BEGIN [A-Z ]*PRIVATE KEY-----\s*$', re.M)


class Hold(Exception):
    """A change that needs a person; the message says why."""


def run(*args, tries=1):
    """Returns a command's output; retries because the network may be down just after wake."""
    while True:
        done = subprocess.run(args, capture_output=True, text=True, timeout=600,
                              env={**os.environ, 'GIT_TERMINAL_PROMPT': '0'})
        if done.returncode == 0:
            return done.stdout.strip()
        tries -= 1
        if tries <= 0:
            raise RuntimeError(f'{" ".join(args)}: {done.stderr.strip()[-300:]}')
        time.sleep(60)


def git(*args, tries=1):
    return run('git', '-C', REPO, *args, tries=tries)


def load(path):
    return json.load(open(path)) if os.path.exists(path) else {}


def save(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w').write(json.dumps(data, indent=2) + '\n')


def files(folder):
    """Returns {relative path: full path} for every file in a folder."""
    out = {}
    for root, dirs, names in os.walk(folder):
        dirs[:] = [d for d in dirs if d not in SKIP]
        for name in names:
            if name not in SKIP:
                full = os.path.join(root, name)
                out[os.path.relpath(full, folder)] = full
    return out


def fingerprint(folder):
    """Returns a hash of a folder's file names, contents and run permissions."""
    h = hashlib.sha256()
    for rel, full in sorted(files(folder).items()):
        h.update(f'{rel}\0{os.access(full, os.X_OK)}\0'.encode())
        h.update(hashlib.sha256(open(full, 'rb').read()).digest())
    return h.hexdigest()


def reject_links(path):
    """Refuses symlinks: copying one could pull a private file from this laptop into the public repo."""
    inside = (os.path.join(r, n) for r, d, f in os.walk(path) for n in d + f)
    if os.path.islink(path) or any(os.path.islink(p) for p in inside):
        raise Hold('upstream now contains a symlink')


def assemble(skill, upstream, dest):
    """Builds in dest what the skill folder should look like, from a downloaded source repo."""
    root = os.path.realpath(upstream)
    for source, target in skill['from']:
        found = glob.glob(os.path.join(upstream, source)) if '*' in source else [os.path.join(upstream, source)]
        if not found or not os.path.exists(found[0]):
            raise Hold(f'removed or renamed upstream ({source} is gone)')
        for path in found:
            if os.path.commonpath([root, os.path.realpath(path)]) != root:
                raise Hold('upstream path leads outside its repo')
            reject_links(path)
            into = os.path.join(dest, target)
            if os.path.isfile(path):
                os.makedirs(into, exist_ok=True)
                shutil.copy2(path, into)
                continue
            for rel, full in files(path).items():
                if 'only' in skill and rel.split(os.sep)[0] not in skill['only']:
                    continue
                os.makedirs(os.path.dirname(os.path.join(into, rel)), exist_ok=True)
                shutil.copy2(full, os.path.join(into, rel))
    # We don't keep Codex's setup files, so an upstream update must not bring them back.
    for path in glob.glob(f'{dest}/agents/openai.yaml') + glob.glob(f'{dest}/agents/*.toml'):
        os.remove(path)
    if os.path.isdir(f'{dest}/agents') and not os.listdir(f'{dest}/agents'):
        os.rmdir(f'{dest}/agents')


def front(text, key):
    """Returns one frontmatter value of a SKILL.md, or ''."""
    block = re.match(r'---\n(.*?)\n---', text, re.S)
    m = block and re.search(rf'^{key}:[ \t]*(.*(?:\n[ \t]+.*)*)', block.group(1), re.M)
    return ' '.join(m.group(1).split()).strip('\'">- ') if m else ''


def check_same_skill(old_dir, new_dir):
    """Holds updates that change what the skill is, not just what it says."""
    if not os.path.isfile(f'{new_dir}/SKILL.md'):
        raise Hold('removed or renamed upstream (no SKILL.md)')
    old, new = (open(f'{d}/SKILL.md').read() for d in (old_dir, new_dir))
    if front(old, 'name') != front(new, 'name'):
        raise Hold(f'renamed upstream to "{front(new, "name")}"')
    alias = re.compile(r'\balias (for|of)\b', re.I)
    if (alias.search(new) and not alias.search(old)) or len(new) < len(old) * 0.3:
        raise Hold('upstream turned it into a pointer or removed most of it')
    if front(new, 'disable-model-invocation') == 'true' != front(old, 'disable-model-invocation'):
        raise Hold('upstream stopped the agent from launching it by itself')


def update_skill(skill, upstream):
    """Updates one skill folder from its downloaded source; returns True if its files changed."""
    folder = f'{REPO}/skills/{skill["folder"]}'
    with tempfile.TemporaryDirectory() as tmp:
        new = f'{tmp}/new'
        os.makedirs(new)
        assemble(skill, upstream, new)
        for name in KEEP:
            if os.path.isfile(f'{folder}/{name}') and not os.path.exists(f'{new}/{name}'):
                shutil.copy2(f'{folder}/{name}', f'{new}/{name}')
        current, wanted = fingerprint(folder), fingerprint(new)
        if current == wanted:  # already up to date, perhaps through another updater
            skill['synced'] = wanted
            return False
        check_same_skill(folder, new)
        if current != skill['synced']:
            raise Hold('upstream changed, but you edited your copy')
        shutil.rmtree(folder)
        shutil.copytree(new, folder)  # same path, so the links in ~/.agents and ~/.claude still work
        skill['synced'] = wanted
        return True


def check_sources(sources, state, force, updated, problems):
    """Downloads each source repo that has new commits and updates its skills."""
    heads = state.setdefault('heads', {})
    for repo in sorted({s['repo'] for s in sources.values()}):
        try:
            head = run('git', 'ls-remote', repo, 'HEAD', tries=3).split()[0]
            if heads.get(repo) == head and not force:
                continue  # nothing new, so nothing to download
            with tempfile.TemporaryDirectory() as tmp:
                run('git', 'clone', '-q', '--depth', '1', repo, f'{tmp}/src', tries=3)
                clean = True
                for name, skill in sources.items():
                    if skill['repo'] != repo:
                        continue
                    try:
                        if update_skill(skill, f'{tmp}/src'):
                            updated.append(name)
                    except Hold as why:
                        clean = False
                        problems.append(f'{name}: {why}')
            if clean:  # a held skill is looked at again tomorrow
                heads[repo] = head
        except Exception as e:  # one broken source must not stop the others
            problems.append(f'{repo}: {str(e)[:200]}')


def commit(paths, message):
    """Commits the changes under paths; returns False if there are none."""
    git('add', '-A', '--', *paths)
    if not git('diff', '--cached', '--name-only', '--', *paths):
        return False
    diff = git('diff', '--cached', '-U0', '--no-color', '--', *paths)
    if SECRET.search('\n'.join(l[1:] for l in diff.splitlines() if l.startswith('+'))):
        git('reset', '-q', '--', *paths)
        raise Hold(f'not committed, something looks like a real key: "{message}"')
    git('commit', '-q', '-m', message, '--', *paths)
    return True


def sync():
    if os.path.exists(f'{REPO}/bin/sync.py'):
        run(sys.executable, f'{REPO}/bin/sync.py', '--quiet')


def update(force):
    """Runs one full pass; returns (updated skill names, problems, pushed)."""
    state, updated, problems, pushed = load(STATE), [], [], False
    # a. Only work on a clean main that matches GitHub.
    if git('branch', '--show-current') != 'main':
        raise RuntimeError('the repo is not on main')
    git('pull', '-q', '--ff-only', tries=3)
    # b. Pick up local changes first, so a skill another updater replaced is seen.
    sync()
    # c. Pull from the sources, then relink anything new.
    sources = load(SOURCES)
    check_sources(sources, state, force, updated, problems)
    save(SOURCES, sources)
    sync()
    # d. One commit for upstream updates, one for everything else that changed here.
    steps = []
    if updated:
        paths = [f'skills/{sources[n]["folder"]}' for n in updated] + ['bin/skill-sources.json']
        steps.append((paths, f'Update {", ".join(updated)} from upstream'))
    steps.append((SYNCED + ['bin/skill-sources.json'], 'Sync local changes'))
    for paths, message in steps:
        try:
            commit(paths, message)
        except Hold as why:
            problems.append(str(why))
    # e. Push whatever is ahead, including a commit an earlier failed push left behind.
    if git('rev-list', '--count', '@{u}..HEAD') != '0':
        git('push', '-q', tries=3)
        pushed = True
    if glob.glob(f'{REPO}/skills/_new/*'):
        problems.append('new skills in skills/_new/ are not pushed until they are filed into a group')
    save(STATE, state)
    return updated, problems, pushed


def log(message):
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    with open(LOG, 'a') as f:
        f.write(f'{datetime.now():%Y-%m-%d %H:%M} {message}\n')
    print(message)


def notify(message):
    if sys.platform == 'darwin' and not os.environ.get('WORKFLOW_NO_NOTIFY'):
        subprocess.run(['osascript', '-e', 'on run argv',
                        '-e', 'display notification (item 1 of argv) with title "workflow skills"',
                        '-e', 'end run', message[:240]], capture_output=True)


def schedule(install):
    """Adds or removes the macOS scheduled job (launchd runs a missed time when the Mac wakes)."""
    plist = f'{HOME}/Library/LaunchAgents/{LABEL}.plist'
    domain = f'gui/{os.getuid()}'
    subprocess.run(['launchctl', 'bootout', f'{domain}/{LABEL}'], capture_output=True)
    if not install:
        if os.path.exists(plist):
            os.remove(plist)
        return print('Daily update removed.')
    os.makedirs(os.path.dirname(plist), exist_ok=True)
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    with open(plist, 'wb') as f:
        plistlib.dump({
            'Label': LABEL,
            'ProgramArguments': [sys.executable, f'{REPO}/bin/daily.py'],
            'EnvironmentVariables': {'PATH': '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin'},
            'StartCalendarInterval': {'Hour': 10, 'Minute': 0},
            'RunAtLoad': True,  # catches up at login if the Mac was off at 10:00
            'StandardErrorPath': LOG,
        }, f)
    run('launchctl', 'bootstrap', domain, plist)
    print(f'Daily update scheduled (10:00 and at login). Log: {LOG}')


def main():
    if '--install' in sys.argv or '--uninstall' in sys.argv:
        return schedule('--install' in sys.argv)
    force, today = '--force' in sys.argv, str(date.today())
    if not force and load(STATE).get('last_run') == today:
        return print('Already ran today. Use --force to run again.')
    try:
        updated, problems, pushed = update(force)
    except Exception as e:  # no last_run saved, so the next login or day tries again
        log(f'FAILED: {e}')
        notify(f'Daily update failed: {e}')
        sys.exit(1)
    save(STATE, {**load(STATE), 'last_run': today})
    log(f'updated: {", ".join(updated) or "nothing"}; pushed: {"yes" if pushed else "nothing to push"}')
    for problem in problems:
        log(f'NEEDS YOU: {problem}')
    if problems:
        notify(f'{len(problems)} item(s) need you: {problems[0]}')
    elif updated:
        notify(f'Updated and pushed: {", ".join(updated)}')


if __name__ == '__main__':
    main()
