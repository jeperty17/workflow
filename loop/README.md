# The loop

A fixed way for an AI coding agent (Claude Code or Codex) to build a feature: plan it with you, build it, check it hard, commit it, then hand it to you to click through. You step in at three points only: planning, the click-through, and approval. The agent does everything else itself.

```
Plan  →  Build  →  Check  →  Commit  →  Click-through  →  (feedback? back to Build)  →  Finish
 you                                       you                                       you approve
```

It's only for features and user stories. Quick fixes, questions and commands never start it.

## How it works

**Two lanes.** The agent picks one by judgement and tells you why; you can overrule it.
- **Full:** new screens, new data, AI features. Planning includes a grilling session, a spec, and design boards.
- **Light:** fixes and polish. A short summary in chat replaces the spec.

**Each phase calls set skills** (named per lane in the project's `.loop/config.json`):

| Phase | What happens | Skills |
|---|---|---|
| Plan | Read the backlog, draft the story, grill every edge case, draw the journey, write the spec | `grilling`, `domain-modeling`, `to-spec`, `find-animation-opportunities` |
| Build | Failing test first, least code that works, UI built to the boards | `implement`, `tdd`, `ponytail`, `apple-design`, `impeccable`, `mobile-native`, `animate` |
| Check | Reviews, browser checks and a design lint run together; every finding goes in one ledger and gets fixed | `code-review`, `ponytail-review`, Codex review, `web-design-guidelines`, `break-ui`, `playwright-cli`, `verification-before-completion` |
| Commit | Small, scoped commits of checked work only | `commit` |
| Click-through | A numbered tour for you on real data | |
| Finish | Merge main, open the PR, update the backlog | `pr`, `backlog-rewrite` |

**The gate keeps it honest.** `gate.py` runs as a hook on every prompt and tool call. It records which skills ran and refuses only two things: opening a PR before checks pass and you approve, and a `git commit` made without the `commit` skill. Skips and approvals count only when your own words are quoted (`gate.py skip … --quote "…"`), so the agent can't talk itself out of a step. On any internal error it lets everything through, so it can never jam your session.

**Design lint.** `design-lint.mjs` opens your running app in a headless browser at four widths and measures the small things people keep pointing out by hand: misaligned columns, uneven gaps, faint text, off-centre icons, clipped labels, phone layout problems. Each finding becomes a ledger row.

The full rulebook, written for the agent, is [`core/loop.md`](core/loop.md).

## What's in this folder

```
loop/
├── core/                      the shared loop; ~/.agents/loop links here
│   ├── loop.md                the rulebook the agent follows
│   ├── gate.py                the gate (hook + commands: begin, advance, check, ready, approve, …)
│   ├── design-lint.mjs        the design lint (Playwright)
│   ├── design-lint.fixture.*  a test page: proves the lint works on your machine
│   ├── taste.md               UI rules learned from past feedback
│   ├── loop-setup/SKILL.md    the skill that sets the loop up in a project
│   └── package.json           the lint's one dependency (playwright)
├── setup/
│   └── global-instructions.md the "Loop engineering" rules for your CLAUDE.md / AGENTS.md
└── examples/
    └── ai-risk-report-generator/   a real project's loop settings (see its README)
```

## Set it up

You need Claude Code or Codex, `git`, `python3`, and `node` for the design lint.

1. **Install.** From the repo root, run `./install.sh`. It:
   - links `core/` to `~/.agents/loop` (and `~/.claude/loop`),
   - links every skill into `~/.agents/skills` and `~/.claude/skills`,
   - adds the gate hook to `~/.claude/settings.json` (and `~/.codex/hooks.json` if you use Codex),
   - appends [`setup/global-instructions.md`](setup/global-instructions.md) to `~/.claude/CLAUDE.md` (and `~/.codex/AGENTS.md`),
   - installs the Claude Code plugins from [`../skills/plugins.json`](../skills/plugins.json).

   Anything it would replace is moved to `~/.agents/backups/` first. Running it again is safe.
2. **For the design lint**, download its browser once: `cd ~/.agents/loop && npx playwright install chromium`.
3. **Per project**, open it in your agent and say **"set up the loop"**. The `loop-setup` skill inspects the repo, asks only what it can't detect, and writes:
   - `.loop/config.json`: base branch, check commands, which skills each phase needs,
   - `.loop/lint.json`: screens and logins for the design lint (UI projects only),
   - a short "Loop engineering" section in the project's instruction file: where stories come from, the story format, how to run the app.
4. **Use it.** Ask for a feature. The agent proposes a lane, then runs the loop.

To check the install: `python3 ~/.agents/loop/gate.py status` should say there's no active run, and
`node ~/.agents/loop/design-lint.mjs --config ~/.agents/loop/design-lint.fixture.json --out /tmp/lint.md` should write a few findings to `/tmp/lint.md`.

### Setting it up with an agent

Point your agent at this repo and say: *"Clone this repo, run install.sh, then set up the loop in my project."* Everything it needs is in this README, [`core/loop.md`](core/loop.md) and [`core/loop-setup/SKILL.md`](core/loop-setup/SKILL.md).

## What a project adds on top

`core/` is the same for every project. Each project adds only its own facts, through the three files `loop-setup` writes. [`examples/ai-risk-report-generator/`](examples/ai-risk-report-generator/) shows a real one: a full-stack app with a React client, a Node gateway and Python services.
