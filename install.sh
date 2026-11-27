#!/usr/bin/env bash
# First-time setup: links this repo's skills and loop into ~/.agents and ~/.claude,
# wires the loop's gate hook, and installs the Claude Code plugins we use.
# Safe to run again: it only fixes what is missing. Anything it would replace is backed up first.
#
#   ./install.sh               everything
#   ./install.sh --no-plugins  skip the Claude Code plugins
#   ./install.sh --sync        also add hooks that run bin/sync.py (for the repo's owner:
#                              new skills and plugin changes flow back into this folder)
#   ./install.sh --daily       also schedule bin/daily.py, which updates skills, commits and
#                              pushes every day (macOS; for the repo's owner)
set -euo pipefail

REPO="$(cd "$(dirname "$0")" && pwd)"
BACKUP="$HOME/.agents/backups/workflow-$(date +%Y%m%d-%H%M%S)"
PLUGINS=1; SYNC=0; DAILY=0
for arg in "$@"; do
  case "$arg" in
    --no-plugins) PLUGINS=0 ;;
    --sync) SYNC=1 ;;
    --daily) DAILY=1 ;;
    *) echo "unknown option: $arg"; exit 2 ;;
  esac
done

say()  { printf '\033[1m%s\033[0m\n' "$*"; }
warn() { printf '\033[33m! %s\033[0m\n' "$*"; }

# Points $1 at $2. A real file or folder already there is moved to $BACKUP, never deleted.
link() {
  local path="$1" target="$2"
  if [ -L "$path" ]; then
    [ "$(readlink "$path")" = "$target" ] && return 0
    rm "$path"
  elif [ -e "$path" ]; then
    mkdir -p "$BACKUP"
    mv "$path" "$BACKUP/$(basename "$path")-$(basename "$(dirname "$path")")"
    warn "moved your existing $path to $BACKUP"
  fi
  ln -s "$target" "$path"
}

# 1. What the loop needs: python3 runs the gate, git is how it sees your work, node runs the design lint.
say "1. Checking tools"
for tool in python3 git; do
  command -v "$tool" >/dev/null || { echo "missing $tool: install it and run again"; exit 1; }
done
command -v node >/dev/null || warn "node not found: everything works except the design lint"

# 2. The loop: ~/.agents/loop is the shared home both Claude Code and Codex read.
say "2. Linking the loop"
mkdir -p "$HOME/.agents" "$HOME/.claude"
link "$HOME/.agents/loop" "$REPO/loop/core"
link "$HOME/.claude/loop" "$HOME/.agents/loop"

# 3. Skills: ~/.agents/skills (Codex and other agents) points at the repo,
#    ~/.claude/skills points at ~/.agents/skills, so both see the same files.
say "3. Linking skills"
mkdir -p "$HOME/.agents/skills" "$HOME/.claude/skills" "$HOME/.claude/agents"
count=0
for skill in "$REPO"/skills/*/*/SKILL.md "$REPO/loop/core/loop-setup/SKILL.md"; do
  dir="$(dirname "$skill")"; name="$(basename "$dir")"
  link "$HOME/.agents/skills/$name" "$dir"
  link "$HOME/.claude/skills/$name" "../../.agents/skills/$name"
  count=$((count + 1))
done
link "$HOME/.agents/skills/INDEX.md" "$REPO/skills/INDEX.md"
link "$HOME/.claude/skills/INDEX.md" "$REPO/skills/INDEX.md"
for agent in "$REPO"/skills/design/impeccable/agents/*.md; do   # impeccable's helper agents
  link "$HOME/.claude/agents/$(basename "$agent")" "$agent"
done
echo "   $count skills linked"

# 4. Hooks: the gate runs on every prompt and tool call (it only ever blocks an early PR
#    or a commit made without the commit skill, and lets everything through on any error).
say "4. Adding the gate hook"
python3 - "$SYNC" "$REPO" <<'PY'
import json, os, sys
sync, repo = sys.argv[1] == '1', sys.argv[2]
home = os.path.expanduser('~')
events = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop']

def add(path, client, extra):
    if client == 'codex' and not os.path.isdir(os.path.dirname(path)):
        return
    data = json.load(open(path)) if os.path.exists(path) else {}
    hooks = data.setdefault('hooks', {})
    wanted = [(e, f'python3 {home}/.agents/loop/gate.py hook --client {client}', {'timeout': 30}) for e in events] + extra
    added = 0
    for event, command, opts in wanted:
        entries = hooks.setdefault(event, [])
        have = [h.get('command', '') for e in entries for h in e.get('hooks', [])]
        key = command.split()[1]  # the script, so an absolute-path copy also counts
        if any(key in c.replace('~', home) for c in have):
            continue
        entries.append({'hooks': [{'type': 'command', 'command': command, **opts}]})
        added += 1
    json.dump(data, open(path, 'w'), indent=2)
    print(f'   {path}: {added} hook(s) added' if added else f'   {path}: already set')

sync_hooks = [(e, f'python3 {repo}/bin/sync.py --quiet', {'async': True}) for e in ('SessionStart', 'Stop')] if sync else []
add(f'{home}/.claude/settings.json', 'claude', sync_hooks)
add(f'{home}/.codex/hooks.json', 'codex', [])
PY

# 5. Global rules: tells the agent when to use the loop. Added once, between markers.
say "5. Adding the loop rules to your global instructions"
for file in "$HOME/.claude/CLAUDE.md" "$HOME/.codex/AGENTS.md"; do
  [ "$file" = "$HOME/.codex/AGENTS.md" ] && [ ! -d "$HOME/.codex" ] && continue
  if grep -q '^## Loop engineering' "$file" 2>/dev/null; then
    echo "   $file: already has it"
  else
    { [ -s "$file" ] && echo; cat "$REPO/loop/setup/global-instructions.md"; } >> "$file"
    echo "   $file: added"
  fi
done

# 6. Design lint: a Playwright script, so it needs its package and a browser.
if command -v npm >/dev/null; then
  say "6. Installing the design lint's browser driver"
  (cd "$REPO/loop/core" && npm install --silent --no-audit --no-fund >/dev/null && echo "   done") \
    || warn "npm install failed in loop/core: the design lint won't run until it works"
  echo "   first lint run needs a browser: cd ~/.agents/loop && npx playwright install chromium"
fi

# 7. Plugins: installed through Claude Code's own plugin manager, from skills/plugins.json.
if [ "$PLUGINS" = 1 ] && command -v claude >/dev/null; then
  say "7. Installing Claude Code plugins"
  python3 -c 'import json,sys; [print(p["plugin"], p["marketplace"]) for p in json.load(open(sys.argv[1]))]' \
    "$REPO/skills/plugins.json" | while read -r plugin market; do
      claude plugin marketplace add "$market" >/dev/null 2>&1 || true   # fails harmlessly if already added
      if claude plugin install "$plugin" >/dev/null 2>&1; then echo "   $plugin"; else warn "could not install $plugin"; fi
    done
elif [ "$PLUGINS" = 1 ]; then
  warn "Claude Code not found: skipped plugins (see skills/plugins.json)"
fi

# 8. Daily updates: optional, because it pushes to this repo's GitHub remote on its own.
if [ "$DAILY" = 1 ]; then
  say "8. Scheduling the daily skill update"
  if [ "$(uname)" = Darwin ]; then python3 "$REPO/bin/daily.py" --install
  else warn "only macOS is supported: schedule 'python3 $REPO/bin/daily.py' yourself"; fi
fi

say "Done."
cat <<EOF
Next: open a project in Claude Code or Codex and say "set up the loop".
The loop-setup skill writes that project's .loop/config.json; then ask for a feature as usual.
How it works: $REPO/loop/README.md
EOF
