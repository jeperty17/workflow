## Loop engineering

Use the loop only when implementing or continuing a user story or feature. Ordinary tasks such as starting Docker, running commands, diagnostics, code inspection, documentation, ad-hoc fixes and general questions stay outside it. Do not start a run or invoke loop-setup for those tasks.

For a user story or feature in a Git project, invoke loop-setup only if `.loop/config.json` is absent or not version 2. Otherwise read `~/.agents/loop/loop.md`, the config and its `instruction_file`, propose the lane (Full or Light, by judgement, pushing back either way), then `gate.py begin`. Keep the project's hard architectural rules. Plan is its own session; Build, Check and Commit run in one session through to the click-through. Pull main once before the first Build, never in feedback rounds, and again only at the PR. Reviews run once per round into one findings ledger; Codex runs on every Full round with a big diff, feedback rounds included, unless I say no Codex; Opus stands in only if Codex fails to run. Commit only checked work, in small scoped commits, before the click-through.

Never ask me to run a command, edit a file or step in for you; do it yourself. When I ask to skip something or approve, pass my exact words to `gate.py skip <step> --quote` or `gate.py approve --quote`; agent reports never count. Use `gate.py wait "Unrelated task"` and `resume` around unrelated work, and `gate.py feedback "<feedback>" --lane …` for actual feature feedback. The gate only ever blocks opening a PR too early and a commit made without calling the `commit` skill first (call it again for each new batch of commits); any gate error lets tool calls through.

Both clients share `~/.agents/loop` (`~/.claude/loop` is a link). Use model IDs supported by the current client. Report missing dependencies as blockers.
<!-- END loop engineering -->
