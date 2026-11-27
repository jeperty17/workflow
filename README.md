# workflow

How we build software with AI coding agents (Claude Code and Codex): **32 skills** that teach the agent specific jobs, and **the loop**, a gated plan → build → check → ship process for features.

Clone it, run one script, and your agent works the same way.

```
workflow/
├── install.sh     one-time setup: links everything into ~/.agents and ~/.claude
├── skills/        the skills, grouped by purpose          → skills/README.md
├── loop/          the feature loop, its gate and lint      → loop/README.md
├── CLAUDE.global.md  the owner's full ~/.claude/CLAUDE.md, for reference
├── bin/sync.py    keeps this repo in step with the owner's machine
└── bin/daily.py   updates skills from their sources every day, then commits and pushes
```

## The two halves

**[Skills](skills/README.md):** a skill is a folder with a `SKILL.md` that an agent loads when a task matches. These cover design, motion, git and delivery, quality checks, and agent habits (cost, status, handoffs). Most fire on their own when your request fits. [INDEX.md](skills/INDEX.md) has one line per skill.

**[The loop](loop/README.md):** for features only. The agent plans with you, builds test-first, reviews its own work with several reviewers and a design lint, commits, then gives you a click-through. A small gate script stops it skipping steps or committing unchecked work. You step in three times: plan, click-through, approve.

## Quick start

You need `git` and `python3`, plus `node` for the design lint, and [Claude Code](https://docs.claude.com/en/docs/claude-code) or [Codex](https://github.com/openai/codex).

```bash
git clone https://github.com/jeperty17/workflow.git ~/workflow
cd ~/workflow
./install.sh
```

Then:
1. Restart your agent so it picks up the skills and hooks.
2. Ask it about any task. Skills load by themselves when they fit.
3. For the loop: open a project and say **"set up the loop"**, then ask for a feature.

`install.sh` links instead of copying. A `git pull` updates everything, and anything it would replace is backed up to `~/.agents/backups/` first. `./install.sh --no-plugins` skips the Claude Code plugins.

### Handing setup to your agent

Paste this into Claude Code or Codex:

> Clone https://github.com/jeperty17/workflow, run its install.sh, read loop/README.md, then set up the loop in this project.

## The owner's global instructions

[`CLAUDE.global.md`](CLAUDE.global.md) is the owner's whole `~/.claude/CLAUDE.md`: coding habits, when to delegate to sub-agents and on which model, output style, frontend checks, and the loop rules. `install.sh` doesn't copy it; it only appends the loop rules to yours. Take whatever parts you like.

## How the files reach your agent

```
~/.claude/skills/<skill>  →  ~/.agents/skills/<skill>  →  workflow/skills/<group>/<skill>
~/.claude/loop            →  ~/.agents/loop            →  workflow/loop/core
```

Claude Code reads `~/.claude/`, Codex and most other agents read `~/.agents/`, and both end up at the same files in this repo. Edit a skill or the loop anywhere and the change is already here, ready to commit.

## Keeping your copy in sync (for forks)

`./install.sh --sync` also adds two Claude Code hooks (session start and end) that run [`bin/sync.py`](bin/sync.py). After each session:

1. A skill you installed some other way is moved into the repo (in `skills/_new/`) and linked back.
2. A skill an updater replaced is copied back over the repo version.
3. [`skills/plugins.json`](skills/plugins.json) is rewritten from your installed plugins.
4. Projects listed in `bin/projects.txt` have their loop settings copied into `loop/examples/`.
5. `~/.claude/CLAUDE.md` is copied to `CLAUDE.global.md`.

What's left for you is to commit and push.

## Daily skill updates (for forks)

`./install.sh --daily` schedules [`bin/daily.py`](bin/daily.py) on macOS. It runs at 10:00, even if no agent is open. If the Mac was asleep it runs on wake, and if it was off it runs at your next login. It runs at most once a day after a successful run.

1. It asks each source in [`bin/skill-sources.json`](bin/skill-sources.json) whether it has new commits. Only a source that has is downloaded.
2. Changed skills are replaced here, so your agents (which link to these files) get them at once.
3. It commits the updates, then commits other changes under `skills/`, `loop/` and `CLAUDE.global.md`, and pushes to `main`. **Half-finished edits in those places are pushed too.** `skills/_new/` and the repo's other files are left for you.

It sends a notification and **leaves a skill alone** if upstream removed or renamed it, turned it into a pointer, stopped the agent from launching it, or added a symlink, or if you edited your copy. A commit that looks like it holds a real API key is blocked. These checks don't review what upstream wrote: new instructions and scripts reach your agent and your public repo unread. Plugins aren't updated by this job.

- **Needs:** push access to your own `origin`, so fork first.
- **Run now:** `python3 bin/daily.py --force`
- **Log:** `~/.agents/workflow-update.log`
- **Stop:** `python3 bin/daily.py --uninstall`
- **Tests:** `python3 bin/test_daily.py`

## Credits

Most skills are other people's work, copied with their licences and unchanged except that Codex setup files (`agents/openai.yaml` and `agents/*.toml`) are left out. The Source column in [skills/INDEX.md](skills/INDEX.md) links each one to its home: emilkowalski, pbakaus, BuilderIO, Leonxlnx, obra, mattpocock, blader, github, microsoft and vercel-labs. Our own work (the loop, `commit`, `pr`, `backlog-rewrite`, `code-walkthrough`, `loop-setup`, the scripts) is MIT licensed; see [LICENSE](LICENSE).
