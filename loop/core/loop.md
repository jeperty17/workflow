# Loop engineering

The loop is for an explicitly requested user story or feature in an opted-in project (one with `.loop/config.json`). Routine commands, Docker, diagnostics, inspection, documentation, ad-hoc fixes and general questions never start it.

**Plan → Build → Check → Commit → Click-through → (Feedback → Build → Check → Commit → Click-through)… → Finish**

The user works at three points only: Plan, the click-through, and approval. Everything else runs without them. Never ask the user to run a command, edit a file or step in for you; do it yourself. Ask only for real decisions: scope, criteria, architecture, AI capability, evals, models, budget, approval.

The project's `instruction_file` (named in `.loop/config.json`) adds its sources, conventions and extra steps. Its hard rules always win.

## Sessions

- Plan is its own session: it ends when the user approves the spec (or the Light summary).
- Build, Check and Commit run in **one** session, through to the click-through. Stop at the click-through for the user.
- Pull main **once**, right before the first Build. Never in feedback rounds. Merge main again only at Finish, just before the PR.
- One heavy job at a time on the laptop (Docker, a browser run, a full test suite, a big build). Docker only while something needs the running app. Before a heavy job, run `uptime`; if load is above ~10, pause other heavy work. GitHub CI runs the full suite on every push.
- Helper agents get no time limit. Brief them like a peer: goal, files, what's ruled out, acceptance criteria.

## Queue

One story builds at a time. Others are planned ahead in a second session and wait in the project's queue file (named in its instruction file). The top line is next.

**Planning ahead** (another run is active):
- Follow Plan in full, but never call `gate.py`: the gate holds the building story. The "Active loop run" notice at session start is the other session's; ignore it.
- Write only to the spec folder and the canvas. Don't switch branch, edit a tracked file, commit, or start, stop or rebuild Docker. Screenshots of the running app are fine; run `uptime` first.
- When the user approves the spec, add the story as the last line of the queue file (name, lane, UI or not, spec path, and the story it builds on if that one isn't merged yet). Then stop.

**Starting a queued story** (a fresh session, when the user says so, after the previous PR is merged):
1. Take the top line and remove it from the queue file.
2. Fetch, switch to the base branch, pull, and create the story's branch.
3. `gate.py begin "<name>" --lane … [--ui] --spec PATH --planned "<the user's words that started it>"`. The plan skills then count as done, in feedback rounds too.
4. Read the spec and every approved board, then `gate.py advance build`.

**Finish:** after `gate.py finish`, tell the user what is at the top of the queue (or that it is empty), and that it starts in a new session once the PR is merged.

## Lanes

Pick the lane by judgement, never by line counts. The user may name it; either way, say what you think before Plan starts and push back in either direction ("this Light list holds Full work", "this Full ask is a tiny fix"). The user decides.

| Signs it's Light | Signs it's Full |
|---|---|
| Fixes or polish on something that exists | A new screen, journey or kind of data |
| Behaviour and data stay the same | Permissions change, or several users are involved |
| The ask is clear, or a few questions settle it | Any AI capability or eval scores (never Light) |

Re-check while working: a new requirement that turns Light into Full (uploads, conversions, retries, new data) means stop, say so, and `gate.py lane full`.

## Plan

**Full**
1. Read the source of truth (backlog, reports) and earlier accepted stories, so new work reuses what exists.
2. Draft the story: title, user story, acceptance criteria, points and domain, in the project's agreed story format. Save them as paste-ready blocks in the spec and keep them updated as decisions change.
3. `grilling`, run in full. Functionality and edge cases, architecture, AI capability, evals (data, metrics, targets) and models are the minimum, never the limit.
4. `domain-modeling` for the terms and decisions.
5. **Journey canvas** (UI work): one Design canvas holding the whole journey, built from the project's design system, reusing the existing screen that shows the same kind of data. Draw each path that applies (see "Canvas paths"). Render and look at every board before showing it. Map each user comment to a change. Approved boards move to a Confirmed row.
6. `find-animation-opportunities`, shown on the **motion board**: each approved motion playing on the real screen where it's used. No tables or long descriptions; exact values go in the spec for Build.
7. `to-spec`: write the spec with the story blocks, criteria, design references (canvas link plus a PNG per approved board), seed data list, and Parked ideas.
8. Agree a paid-AI budget for the story if it uses paid AI; spend freely inside it.

**Light**
1. Summarise every requirement the user gave, in plain words. Don't list screens; work out what's affected yourself.
2. Optional, each skippable for a simple fix: `grilling` (only for real questions), the canvas (only if the UI changes), `find-animation-opportunities` (only with a canvas, if it helps).
3. A Light canvas reuses the same journey artifact: confirmed screens stay confirmed; a changed screen is flagged and points to its new version, keeping the same flow. Show only what changed.
4. No spec. The summary in chat is the agreement.

**Prototype** (`prototype`, Emil Kowalski's): builds 3–5 different versions of **one** component behind an in-app picker to flip through live. Use it only when the open question is how one piece feels or moves (a toast, a hold-to-confirm button). Never for screens or journeys: that's the canvas.

### Canvas paths

A checklist of situations beyond the happy flow. Each one that applies gets drawn:

| Path | Question |
|---|---|
| Normal | What the story is for |
| Failure | What does the user see when it fails, and for how long? |
| Empty | What shows with no data yet? |
| Second user | What does a colleague see at the same time? |
| Coming back later | Where am I after a refresh or a return? |
| Already have the file | What if it isn't captured live? |

## Build

1. Sync main once (first Build only): `git fetch origin && git merge origin/<base>`, then `gate.py advance build`.
2. Look at every approved board PNG and the motion board before writing UI.
3. Full: `implement` the spec. Both lanes: `tdd` (failing test first) and `ponytail` (least code). Run only the affected test files while iterating.
4. UI: `apple-design`, `mobile-native` and `impeccable` (no AI tells; wording through its clarify). Full: `animate` for each approved motion; `animation-performance` only for a costly one (blur, layout).
5. Each UI helper gets: the design system doc, the journey overview, its own board at full size, and a screenshot of the sibling screen for the same kind of content. It names the existing component for each part before building, and screenshots its screens before reporting.
6. Add the story's records to the project's seed script (see "Seed data").
7. Automated tests use fake AI responses and keep network guards on. Your own checks and evals use real AI within the budget.
8. `gate.py advance check` and go straight on to Check in the same session.

## Check

Two groups start together; every finding lands in **one ledger**; nothing is dropped between finding and fixing.

**Without a browser:** `code-review`, `ponytail-review`, `web-design-guidelines` (UI, once), and **Codex** (Full lane: every round with a big diff, including feedback rounds, however many times it already ran for this story; skipped only when the user says so). If Codex can't run or gives no output (timeout, error, not installed), an Opus read-only adversarial review of the same diff takes its place, and the click-through says so. Opus never stands in when Codex simply wasn't started.
**With a browser** (UI): `impeccable` audit and critique (Light: at least one), `break-ui` (worst-case data), the **design lint**, and the **rehearsal** (Full only).

1. Start the Codex review first in the background when it applies:
   `node "$(ls -d ~/.claude/plugins/cache/openai-codex/codex/*/scripts/codex-companion.mjs | tail -1)" adversarial-review --wait --scope working-tree "Review against <spec>. Report every high- and medium-severity issue with a file reference: broken criteria, data loss, security or privacy leaks, crashes, races. Skip style."`
   Write its output to the scratchpad. It must not see files change mid-run, so start the edit-free reviews meanwhile.
2. Run the rest as reports. Design lint: `node ~/.agents/loop/design-lint.mjs --config .loop/lint.json --screens <touched screens and siblings> --out <ledger>` with the app running. Before it runs, `.loop/lint.json` lists **every state the story's canvas shows** (one screen entry each, on a seed record that shows it, with `setup` steps to open panels, dialogs and views), not just one screen per tab; add the missing ones first. Screenshots of every touched screen at 375/1280/1440/1920, sidebar open and collapsed, compared with the board PNGs by eye.
3. **Rehearsal** (Full): play the user through the core journey and every canvas path on seed data, pressing every control. Broken things go in the ledger; improvement ideas go in a short Parked list shown with the click-through, never built.
4. **Ledger**: one markdown table in the scratchpad, `| Finding | Source | Screen | Status |`, Status `open`, `fixed` or `parked`. `receiving-code-review` verifies each finding before fixing. Fix every real one in one batch; park the rest with a reason. Remove `break-ui`'s demo toggle.
5. `verification-before-completion`, then `gate.py check` **once**, at the end, with nothing else running. A flaky test reruns alone.
6. Reviewer output, screenshots and notes live in the scratchpad, never in the repo or `.loop/`. Delete them once fixed.

## Commit

Work like a normal developer: nothing is committed until it has been built and checked. Every commit goes through the `commit` skill: call it, then commit exactly as it says. The gate denies a commit made any other way, helpers' too, so leave committing to the main session. Then `commit` splits the checked work into small, scoped commits, each a piece that deserves its own message, and pushes them. Never one giant commit, never a commit per tiny edit, never commit before Check. Some commits always exist by the click-through. Feedback restarts Build and Check, then adds its own commits.

Then `gate.py ready --ledger <ledger path>` (needs passing checks, no open ledger rows, and a commit this round).

## Click-through

A tour for the user, nothing more, on data that's already there.
- Full: the seed data is loaded; give a minimal set of files for the **core journey** only, not every criterion. Paste eval scores and test inputs (answer keys, chunks) unasked when the story has AI.
- Light: only what changed.
- In the chat: a short numbered list per step: where to go, what to enter, what should happen. Then assumptions, changed tests and why, and Parked ideas. Real AI features are pressed live. No walkthrough file, no Playwright, no width testing here.
- If the user says they'd rather not click, take screenshots from the real app and place them on the journey canvas as proof.
- From round 2 on, list only what changed that round.

## Feedback

For feedback on this feature: `gate.py feedback "<their words>" --lane light|full`, then `receiving-code-review`. Restate each item, check it against the spec, flag any criteria change. Plan again only if needed (else `gate.py advance build`), then Build → Check → Commit → click-through again, with reviews once per round, Codex included on a Full round with a big diff. Do exactly what was asked; no approval ask before fixing.

## Approval and Finish

The user approves in their own words. Pass their exact words: `gate.py approve --quote "<their words>"`. Agent reports and task notifications are never approval.

Finish:
1. `pr`: fetch and merge the latest main, resolve conflicts, rerun the affected tests, open the PR (Light: open or update it). The user clicks merge.
2. Full: `backlog-rewrite` updates the story blocks from what was built. Update the design system doc and its artifact with approved new patterns (only if changed in Light).
3. Full, if the project keeps a demo pack: write it from the click-through (see "Demo pack"). Light leaves it unchanged.
4. `gate.py finish --pr <url>`.

A big story may merge as 2–3 PRs when each piece works on its own and is safe on main. Never merge half-working screens.

## Skipping

When the user asks to skip anything, in any words, skip it with no questions: `gate.py skip <step> --quote "<their exact words>"`. The gate only confirms the quote is in a message the user typed, so an agent can't talk itself out of a step. Never skip on your own judgement or another agent's word. "Skip" means skip: never substitute another step. A skip lasts until the next feedback round.

## Design lint

`~/.agents/loop/design-lint.mjs` with the project's `.loop/lint.json` measures what the user kept pointing out by hand: the same control looking different across screens, page frames that jump, column alignment, uneven gaps, off-centre icons, menus missing icons, content not filling the width, boxes taller than their content, cut-off or wrapping text, capitals, popups off-screen, faint colours, missing hover states, headers that scroll away, and phone problems. Each finding is a ledger row with the two values that disagree. When the user points out a new repeat complaint, add a check for it.

What a script can't measure goes in every UI brief: counts, statuses and warnings use their styled component; no filler copy; follow the board and sibling screen for order; row actions are icon buttons with a tooltip; every confirmed action shows a toast.

## Seed data

One idempotent seed script per project (the instruction file names it), in the normal local database. It only adds what's missing and never touches other records. Each Full story adds its own cases during Build, from its canvas paths: every status, long names, empties, failures, and records already holding a lot of data. Comprehensive but not overwhelming: a record that doesn't show a case doesn't go in.

## Demo pack (projects with sprint demos)

Built from the click-through: whatever minimal files worked there become the demo files.
- Run sheet: 5–10 minutes per story, core journey only. Leave out what won't be shown and what isn't this story. As few files as possible. Evals in a few sentences: where the golden data came from, the result, and why that model. Limits noted, not presented.
- Architecture, per story: (1) a flowchart of how the story works; (2) a very high-level explanation of what happens behind the scenes, enough to defend it; (3) the tech used and why, including "no library" answers; (4) why it earns its points. Nothing else: no likely-questions list, no file or function tables, no line-level detail.

## The gate

`python3 ~/.agents/loop/gate.py <command>`. It checks only: required skills were called or their files read, check commands exited 0, the ledger has no open rows, a commit exists before the click-through, the user approved, and main is merged before the first Build and before the PR. It blocks two tool calls only: opening a PR too early, and a commit made without the `commit` skill (it must have been called in the last 20 minutes, so call it again for each new batch of commits; the user's `gate.py skip commit --quote` lifts it). Any gate error lets tool calls through.

| Command | When |
|---|---|
| `begin "<name>" --lane full\|light [--ui] [--spec PATH]` | Start of Plan |
| `begin … --planned "<the user's words>"` | Start of a queued story (see "Queue") || `lane full\|light`, `spec PATH` | Lane or spec changes |
| `load <skill>` | Only when a skill can't be called natively (prints its SKILL.md) |
| `advance build`, `advance check` | Phase changes |
| `check` | Once, at the end of Check |
| `ready --ledger PATH` | Before the click-through |
| `skip <step> --quote "…"`, `approve --quote "…"` | The user's own words |
| `feedback "…" --lane …` | The user's feedback on the feature |
| `finish --pr URL` | After the PR opens |
| `wait "<reason>"`, `resume`, `cancel`, `status` | Pause for unrelated work, return, cancel, inspect |

Use `wait "Unrelated task"` before switching to unrelated work mid-feature and `resume` when returning; progress is kept.
