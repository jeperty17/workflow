# Skills

A skill is a folder with a `SKILL.md`: instructions an AI coding agent loads when a task matches its description. Claude Code reads them from `~/.claude/skills/`, Codex and most other agents from `~/.agents/skills/`. Some ship scripts or reference files too.

This folder holds the 32 we use day to day, sorted by what they're for:

| Folder | What's inside | Example |
|---|---|---|
| [`design/`](design/) | Making screens look and feel right | `impeccable`, `apple-design`, `mobile-native` |
| [`motion/`](motion/) | Deciding what moves, how, and what shouldn't | `animate`, `find-animation-opportunities` |
| [`git-and-delivery/`](git-and-delivery/) | Commits, PRs, explaining what shipped | `commit`, `pr`, `visual-recap` |
| [`quality/`](quality/) | Proving work is right before calling it done | `verification-before-completion`, `playwright-cli` |
| [`agent-habits/`](agent-habits/) | How the agent spends money, reports status, hands over, writes | `efficient-orchestrator`, `quick-recap` |

**[INDEX.md](INDEX.md)** has one line per skill: when to use it, which loop phase calls it, and where it came from.
**[plugins.json](plugins.json)** lists the Claude Code plugins we also use (they add more skills, like `grilling` and `tdd`).

## How we use them

1. **Most skills fire on their own.** The agent reads every skill's one-line description and loads the full skill when your request matches. Ask for "a toast that confirms the save" and `animate` and `ask-sonner` come in by themselves.
2. **Some are manual only.** `prototype`, `pick-ui-library`, `review-animations`, and the plugin skills `to-spec` and `implement`: type `/name` (or ask for it by name) when you want them.
3. **The loop calls the rest for you.** For a feature, the [loop](../loop/README.md) runs a fixed set per phase: `grilling` and `find-animation-opportunities` while planning, `tdd`, `ponytail`, `impeccable` and `apple-design` while building, the review skills while checking, `commit` and `pr` at the end. A gate makes sure none get skipped.
4. **Global habits sit in your instruction file.** One line each in `CLAUDE.md` / `AGENTS.md` makes a skill always-on, for example "use /quick-recap for final status" or "use /stay-within-limits on long parallel runs".

## Daily updates

[`../bin/daily.py`](../bin/daily.py) keeps downloaded skills current from the sources in [`../bin/skill-sources.json`](../bin/skill-sources.json). To track a new one, add its folder, repo and path there with `"synced": ""`, while your copy still matches the source. `redesign-existing-projects` isn't listed because upstream removed it.

## Where they came from

28 of the 32 are other people's, copied unchanged apart from leaving out Codex setup files, each with its repo's `LICENSE` (all MIT or Apache 2.0). The **Source** column in [INDEX.md](INDEX.md) links each one to its repo; star them there. 4 are ours: `commit`, `pr`, `backlog-rewrite` and `code-walkthrough`, plus `loop-setup`, which lives with the loop.

To update one later, copy the newer folder from its source repo over ours. Or reinstall it with its usual installer: on the owner's machine, `bin/sync.py` notices the fresh copy and brings it back into this repo.

## Adding a skill

Put the folder in the category that fits, add a row to [INDEX.md](INDEX.md), and run `./install.sh` again to link it. (On the owner's machine a newly installed skill shows up in `skills/_new/` by itself; move it into a category.)
