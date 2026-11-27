# Project instructions (loop sections)

Copied from this project's instruction file by bin/sync.py.

## Loop engineering

One folder only: all work happens in this `ai-risk-report-generator` folder. A new story is a new branch here. Never create a git worktree or a second copy of the repo, including for sub-agents or while another branch has an open PR.

Use the shared baseline at `~/.agents/loop/loop.md` (lanes, phases, ledger, commits, click-through, gate) and this project's `.loop/config.json` only when implementing or continuing a user story or feature. Routine commands, Docker, diagnostics, inspection, documentation, ad-hoc fixes and general questions stay outside the loop. Both Claude Code and Codex read this file. Below are only this project's specifics.

**Queue.** Queue file: `.local-docs/queue.md`. A story planned while another is building follows the baseline's "Queue" section: plan it without the gate, add it to the queue file when I approve the spec, and build it in a fresh session after the earlier PR is merged.

1. **Plan.** If the Drive tools aren't loaded, read the backlog through a fresh session (`claude -p "<what to read>" --model haiku --allowedTools "mcp__claude_ai_Google_Drive"`) instead of stopping. Stories and criteria come from the VETTED backlog; check the Finalised backlog's Sprint tabs for what earlier sprints built and for accepted points to compare against (reference docs below). Story format: INVEST, role-goal-benefit, Gherkin criteria, points on the person-day scale. Paid AI hard cap: $20 per story; spend freely inside the agreed budget. The canvas is built from `docs/design-system-v2.md` and its artifact. Spec folder: `.local-docs/specs/sprint-<n>/<story-id>/<story-id>.md`, with a PNG of every approved board in `<story-id>/boards/v1/` (`01-<Screen>.png` …); a later round holds only changed boards in `boards/v2/` (then `v3/`) under the same numbers, and the latest version of each number wins.
2. **Build.** Follow the comments and frontend sections below. Seed script: `.local-docs/seed/seed.py` (idempotent, normal `riskreport` database; each Full story appends its cases there). The boards are a baseline: make screens look better than them, never different in kind.
3. **Check.** Design lint config: `.loop/lint.json`. Screens are checked at 375/1280/1440/1920 with the sidebar open and collapsed.
4. **Click-through.** Normal local database (`riskreport`) with its existing data plus the seed; no demo database, and never erase local data. Start the stack only if it isn't running: `docker compose --profile local-db up -d --build` from the repo root; client http://localhost:3000, gateway http://localhost:4000; see `.local-docs/commands.md` and `docs/RUNNING.md`. Upload files go in `.local-docs/golden/<story>/`, never a temp folder.
5. **Feedback.** Add feedback-derived UI rules to `~/.agents/loop/taste.md` only when they apply across projects; keep project-specific rules here.
6. **Finish.** UI stories add approved new patterns to `docs/design-system-v2.md` (and its changelog) and to the design system artifact. The demo pack lives in `.local-docs/walkthroughs/sprint-<n>/` (run sheet and architecture doc) with its files in `.local-docs/golden/sprint-<n>-demo/`; follow the baseline's demo pack rules. Never merge or deploy; the user clicks merge in the merge queue. Explaining (visual-recap, code-walkthrough) is ad hoc, only when I ask.

**Scope.** You and every helper agent change only what the acceptance criteria, the spec or my feedback name. Never remove or change an existing control, feature or teammate's work unless I asked for it (asking to remove, redesign or rethink something counts). "In future" applies to later work, not to what is running now.

At each phase, read `~/.agents/skills/efficient-orchestrator/SKILL.md` and follow it to decide delegation; this is my standing request for it. A missing skill, connector or dependency is a specific blocker, not permission to skip it silently. The to-spec and implement plugin skills are manual-invocation-only: read their SKILL.md (a file read counts for the gate). This project's scope and approval rules override their generic extra-story, publishing and early-commit instructions. Do not create acceptance criteria or tracker entries I did not request.

## Frontend changes

If a story touches the frontend:

- **Apple design, always:** every frontend change uses the `apple-design` skill while building and reviewing. The whole frontend is being redesigned to this look, starting from the knowledge chatbot (`client/src/features/chat/`), which already uses it. Keep Marsh navy as the brand colour and one font family throughout. Everything a screen opens (buttons, dialogs, toasts) follows the same look.
- `docs/design-system-v2.md` is the supporting guide: consistency across the app first, then the colours, type, components, toasts (Sonner), motion and screen rules we settled on, with a link to its design system artifact. Read it before any UI work and follow it. Get everything from v2 first; only where it gives no guidance, use the old `docs/design-system.md`. `apple-design` sets the feel where neither says anything. Restyle old components to v2 as you touch them.
- Every frontend change, however small, uses the `impeccable` skill and its vocabulary while building, and its audit/critique during Check. In Check, also screenshot the change with playwright-cli at 375/1280/1440/1920 and fix what the screenshots show before handing over.
- **Mobile responsive, always:** every UI change must look clean and stay fully usable as a web page on a phone (375px wide and up): no horizontal scroll, no clipped or overlapping text, tap targets at least 44px, tables and side panels that reflow or collapse, dialogs that fit the screen. Build it with the `impeccable` skill (its adapt/responsive guidance) and check it with playwright-cli at 375px, driving the flow (not just a screenshot) to prove it still works there. Fix mobile issues before handing over, same as desktop ones.
- Build step: use /impeccable to build new UI.
- Check step: run /impeccable audit and /impeccable critique to surface areas of improvement, then /impeccable polish to fix what they find.
- Split React files the way `client/src/features/assessments/` does, so no file gets bloated:
  - `screens/`: one file per screen or tab. It holds that screen's state and wiring, and anything only it uses.
  - `components/`: the pieces a screen is built from, such as dialogs, rows, sheets and form sections. Put each one in its own file, even if only one screen uses it today.
  - Feature root: the container (e.g. the tab switcher), `api.ts`, hooks, formatting helpers, CSS and tests.
  - Plan the split before writing. When a file passes \~300 lines or holds several unrelated components, move them out.

## Comments

Write comments so I can review the code from the comments alone. Plain English, short, and sparse.

- **File header:** 1–4 lines at the top of every new file: what it is, which story, and where it sits in the flow ("Called by X. Calls Y.").
- **Block comment:** one short comment above each function or block whose job isn't obvious from its name. Say what it does in plain words, then why, when there was a choice.
- **Steps:** in the main function of a flow, label the stages (`// a.`, `# 1.`) so the code reads like the flow.
- **Consequences:** when a line guards against a failure, name the failure it prevents ("without this, a Redis error would crash the gateway").
- **Jargon:** define a technical term in a few words the first time a file uses it (e.g. "sha256 is a fingerprint that proves a copy matches").
- **Links:** when a value must match another file or service, name that file (`# must match server/src/services/ingestion-queue.service.ts`).
- **Density:** leave obvious lines bare. About one comment per 10–15 lines; a file that needs more should be split.

The IN-01 files are the reference example (e.g. `server/src/services/knowledge-document.service.ts`, `microservices/ingestion-service/app/worker.py`).
