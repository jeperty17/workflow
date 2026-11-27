#!/usr/bin/env python3
"""Pull changes made outside the repo back into it, so a commit is all that's left.

Run by the Claude Code hooks (SessionStart and Stop) that install.sh adds when
you pass --sync. Safe to run any time; it is quiet when nothing changed.

  1. A skill that arrived as a real folder in ~/.agents/skills or ~/.claude/skills
     (a fresh install, or an updater that replaced our link) is copied into the
     repo and replaced by a link. New skills land in skills/_new/ until you file them.
  2. Links that point at a moved or deleted repo skill are fixed or removed.
  3. skills/plugins.json is rewritten from the installed Claude Code plugins.
  4. Each project listed in bin/projects.txt has its loop files copied into
     loop/examples/<project>/ (test-login passwords are blanked).
  5. The "Loop engineering" section of ~/.claude/CLAUDE.md is copied to
     loop/setup/global-instructions.md, and the whole file to CLAUDE.global.md.

The loop itself (~/.agents/loop) is a link to loop/core, so it never needs syncing.
"""
import glob, json, os, re, shutil, sys

HOME = os.path.expanduser('~')
REPO = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))
AGENTS, CLAUDE = f'{HOME}/.agents/skills', f'{HOME}/.claude/skills'
NOT_SKILLS = {'synced', '.trash'}  # synced = skills Claude's apps manage themselves
NOT_LISTED = {'codex@openai-codex'}  # installed here, but not part of the shared setup
IGNORE = shutil.ignore_patterns('.DS_Store', '.git', 'node_modules', '__pycache__')


def repo_skills():
    """Returns {name: folder} for every skill in the repo, loop-setup included."""
    found = {os.path.basename(os.path.dirname(p)): os.path.dirname(p)
             for p in glob.glob(f'{REPO}/skills/*/*/SKILL.md')}
    found['loop-setup'] = f'{REPO}/loop/core/loop-setup'
    return found


def link(path, target):
    """Points path at target, replacing whatever is there."""
    if os.path.islink(path) and os.readlink(path) == target:
        return False
    if os.path.islink(path) or os.path.isfile(path):
        os.remove(path)
    elif os.path.isdir(path):
        shutil.rmtree(path)
    os.symlink(target, path)
    return True


def adopt_new_folders(skills, say):
    """Copies real skill folders into the repo, newest copy winning."""
    for base in (AGENTS, CLAUDE):
        for path in glob.glob(f'{base}/*/'):
            path, name = path.rstrip('/'), os.path.basename(path.rstrip('/'))
            if os.path.islink(path) or name in NOT_SKILLS or not os.path.isfile(f'{path}/SKILL.md'):
                continue
            dest = skills.get(name) or f'{REPO}/skills/_new/{name}'
            if os.path.isdir(dest) and os.path.getmtime(dest) > os.path.getmtime(path):
                continue  # the repo copy is newer (e.g. the other folder held an old duplicate)
            shutil.rmtree(dest, ignore_errors=True)
            shutil.copytree(path, dest, ignore=IGNORE)
            skills[name] = dest
            say(f'adopted {name} -> {os.path.relpath(dest, REPO)}')


def relink(skills, say):
    """Makes both skill folders point at the repo; drops links to skills the repo no longer has."""
    for name, folder in skills.items():
        if link(f'{AGENTS}/{name}', folder):
            say(f'linked {name}')
        link(f'{CLAUDE}/{name}', f'../../.agents/skills/{name}')
    for base in (AGENTS, CLAUDE):
        for path in glob.glob(f'{base}/*'):
            if os.path.islink(path) and not os.path.exists(path) and os.path.basename(path) not in skills:
                os.remove(path)
                say(f'removed dead link {path}')
    index = f'{REPO}/skills/INDEX.md'
    for base in (AGENTS, CLAUDE):
        link(f'{base}/INDEX.md', index)


def link_agents():
    """Links impeccable's helper agents, so one added by an update works; drops links to removed ones."""
    os.makedirs(f'{HOME}/.claude/agents', exist_ok=True)
    for agent in glob.glob(f'{REPO}/skills/design/impeccable/agents/*.md'):
        path = f'{HOME}/.claude/agents/{os.path.basename(agent)}'
        if os.path.islink(path) or not os.path.exists(path):  # never replace a real file of yours
            link(path, agent)
    for path in glob.glob(f'{HOME}/.claude/agents/*.md'):
        if os.path.islink(path) and not os.path.exists(path) and os.readlink(path).startswith(REPO + '/'):
            os.remove(path)


def write_plugins():
    """Writes skills/plugins.json: each enabled plugin and where its marketplace lives."""
    installed = json.load(open(f'{HOME}/.claude/plugins/installed_plugins.json')).get('plugins', {})
    markets = json.load(open(f'{HOME}/.claude/plugins/known_marketplaces.json'))
    enabled = json.load(open(f'{HOME}/.claude/settings.json')).get('enabledPlugins', {})
    out = []
    for pid, entries in sorted(installed.items()):
        if not enabled.get(pid) or pid in NOT_LISTED:
            continue
        _, market = pid.split('@')
        src = markets.get(market, {}).get('source', {})
        out.append({'plugin': pid, 'version': entries[-1].get('version'),
                    'marketplace': src.get('repo') or src.get('url') or market})
    text = json.dumps(out, indent=2) + '\n'
    path = f'{REPO}/skills/plugins.json'
    if not os.path.exists(path) or open(path).read() != text:
        open(path, 'w').write(text)


def section(text, heading):
    """Returns one '## heading' section of a markdown file, or ''."""
    m = re.search(rf'^## {re.escape(heading)}\n.*?(?=^## |\Z)', text, re.S | re.M)
    return m.group(0).rstrip() + '\n' if m else ''


def mirror_projects():
    """Copies each listed project's loop config and instruction sections into loop/examples/."""
    listed = f'{REPO}/bin/projects.txt'
    if not os.path.exists(listed):
        return
    for project in filter(None, (l.strip() for l in open(listed) if not l.startswith('#'))):
        project = os.path.expanduser(project)
        cfg_path = f'{project}/.loop/config.json'
        if not os.path.exists(cfg_path):
            continue
        out = f'{REPO}/loop/examples/{os.path.basename(project)}'
        os.makedirs(out, exist_ok=True)
        cfg = json.load(open(cfg_path))
        shutil.copy2(cfg_path, f'{out}/config.json')
        lint = f'{project}/.loop/lint.json'
        if os.path.exists(lint):
            data = json.load(open(lint))
            for user in data.get('users', {}).values():
                user['password'] = '<password>'  # never publish logins, even local test ones
            open(f'{out}/lint.json', 'w').write(json.dumps(data, indent=2) + '\n')
        text = open(f'{project}/{cfg.get("instruction_file", "CLAUDE.local.md")}').read()
        parts = [section(text, h) for h in ('Loop engineering', 'Frontend changes', 'Comments')]
        body = '# Project instructions (loop sections)\n\nCopied from this project\'s instruction file by bin/sync.py.\n\n' + '\n'.join(p for p in parts if p)
        open(f'{out}/instructions.md', 'w').write(body)


def main():
    quiet = '--quiet' in sys.argv
    say = (lambda m: None) if quiet else print
    skills = repo_skills()
    adopt_new_folders(skills, say)
    relink(skills, say)
    link_agents()
    write_plugins()
    mirror_projects()
    global_rules = open(f'{HOME}/.claude/CLAUDE.md').read()
    open(f'{REPO}/CLAUDE.global.md', 'w').write(global_rules)  # not named CLAUDE.md, so it never loads as this repo's rules
    loop_rules = section(global_rules, 'Loop engineering')
    if loop_rules:  # the global rules install.sh adds to CLAUDE.md / AGENTS.md
        open(f'{REPO}/loop/setup/global-instructions.md', 'w').write(loop_rules)
    if glob.glob(f'{REPO}/skills/_new/*') and not quiet:
        print('New skills are waiting in skills/_new/: move each into a category and add it to skills/INDEX.md.')


if __name__ == '__main__':
    try:
        main()
    except Exception as e:  # a hook must never break the session
        print(f'workflow sync skipped: {e}', file=sys.stderr)
