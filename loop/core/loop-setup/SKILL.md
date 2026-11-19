---
name: loop-setup
description: Set up or customize the user's development loop for a project, including planning conversations, verification, a human click-through, and commit/PR after acceptance. Use when asked to set up the loop or change a project's loop preferences.
---

# Set up the loop

The loop applies only to user stories and features. Routine commands, Docker, diagnostics, inspection, documentation, ad-hoc fixes and questions never need setup or a run.

Read `~/.agents/loop/loop.md` first: it is the shared baseline (lanes, phases, ledger, commits, click-through, gate). Configure the shared gate `~/.agents/loop/gate.py` and the shared design lint `~/.agents/loop/design-lint.mjs`; never create project-specific copies of either. Do the setup yourself: never ask the user to run a command or edit a file.

1. **Inspect** the repo, CI and docs: base branch, check commands per package, UI paths, how the app starts, test logins, the design system doc, which skills are installed, and whether instructions are personal or shared.
2. **Ask only what you can't detect**, in one batch, with your suggested answer for each: the source of truth for stories, the story format, whether the project keeps a demo pack, the seed script location, any paid-AI rules. Use answers the user already gave without asking again.
3. **Write the config before anything reads it.** Write `.loop/config.json` (schema below) in a single step. Exclude `.loop/` through the local Git exclude file (`git rev-parse --git-path info/exclude`); never edit shared ignore or CI files.
4. **Write `.loop/lint.json`** for UI projects: base URL, login steps, every main screen (name, path, sibling group), the sidebar toggle selector, widths `[375, 1280, 1440, 1920]`, the header case rule, known names, ignore selectors. Run the lint once on the running app and confirm its top findings are real before calling it ready.
5. **Instruction file**: add or update a short `Loop engineering` section in `CLAUDE.local.md` (shared repo) or `CLAUDE.md` (if the user wants shared rules). Include only project specifics: sources of truth, story format, seed script path, run and click-through commands, demo pack location, extra steps. Point to `~/.agents/loop/loop.md`; don't copy it. Set `instruction_file` to that file so Codex reads the same rules. Keep unrelated content.
6. **Verify** without a fake story: validate the JSON; feed the hook a `PreToolUse` and a `UserPromptSubmit` event and confirm it prints `{}` and never blocks (`echo '{"hook_event_name":"PreToolUse","cwd":"'$PWD'","tool_name":"Bash","tool_input":{"command":"ls"}}' | python3 ~/.agents/loop/gate.py hook --client claude`); confirm `gate.py status` runs. The global hooks (Claude `~/.claude/settings.json`, Codex `~/.codex/hooks.json`) call `gate.py hook` once for all projects; install them only if missing.

For an active run in the project, get the user's say-so before cancelling it to reconfigure.

## Configuration

```json
{
  "version": 2,
  "base": "main",
  "instruction_file": "CLAUDE.local.md",
  "spec_dir": ".local-docs/specs",
  "ui_paths": ["client/src/"],
  "skills": {
    "full": {
      "plan": ["grilling", "domain-modeling", "to-spec"],
      "build": ["implement", "tdd", "ponytail"],
      "check": ["code-review", "ponytail-review", "receiving-code-review", "verification-before-completion"],
      "commit": ["commit"],
      "pr": ["backlog-rewrite", "pr"]
    },
    "light": {
      "plan": [],
      "build": ["tdd", "ponytail"],
      "check": ["code-review", "ponytail-review", "receiving-code-review", "verification-before-completion"],
      "commit": ["commit"],
      "pr": ["pr"]
    }
  },
  "ui_skills": {
    "full": {
      "plan": ["find-animation-opportunities"],
      "build": ["apple-design", "mobile-native", "impeccable", "animate"],
      "check": ["web-design-guidelines", "break-ui", "impeccable", "playwright-cli"]
    },
    "light": {
      "build": ["apple-design", "mobile-native", "impeccable"],
      "check": ["web-design-guidelines", "break-ui", "impeccable", "playwright-cli"]
    }
  },
  "check": ["cd client && npm test && npm run build"],
  "check_timeout": 600,
  "skill_paths": {}
}
```

- Use the project's real commands. Start each package's command with `cd <dir> &&` so `gate.py check` skips packages with no changes; set `"check_all": true` to always run everything.
- `ui_skills` apply when the run was begun with `--ui` or files under `ui_paths` changed.
- Drop `backlog-rewrite` when the project has no backlog. Use `skill_paths` (`{"name": "/dir/holding/SKILL.md"}`) only when a skill isn't found in `~/.agents/skills`, `~/.claude/skills` or a plugin cache.
- `.loop/state.json` is written by the gate; never write completed steps or approval into it.
