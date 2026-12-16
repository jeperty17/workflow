# workbench

A Claude Code mod (function-hooks plugin), drawn for the desktop app; terminal and VS Code get a plain text version.

- **Row above the prompt:** 5-hour and weekly limits, loop step, last turn's cost, recommended model.
- **Agents pane** (`/workbench`): context and limits, a Handoff button, the main task list, and each subagent's key stages.
- **Limit guard:** at 92% of a plan limit no new agents start; at 97% only what a handoff needs runs.
- **Handoff:** runs `/mattpocock-skills:handoff` at 92% of a limit or 85% context. It never compacts.

It uses some of your plan limit: one small Haiku call per prompt, and a few per subagent.

## Install

Add the folder to `env` in `~/.claude/settings.json`, then open a new session:

```json
"env": { "CLAUDE_CODE_PLUGIN_DIRS": "/path/to/workflow/mods/workbench" }
```

Needs the `mattpocock-skills` plugin for the handoff. The loop step appears only in projects set up for [the loop](../../loop/README.md).

Test with `claude plugin test mods/workbench`.
