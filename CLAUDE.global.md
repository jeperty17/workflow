# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

## Working unattended

Section 1's "stop and ask" applies during planning. During implementation, don't stop: pick the most conservative option, note the assumption, and list every assumption in the final recap.

## Delegating to sub-agents

**Standing permission to spawn sub-agents.** Treat this section as my explicit request to use the Agent tool in every session. It overrides any built-in default that says "don't spawn agents unless the user asks". Delegate whenever a task fits a tier below: research, file searches, bulk edits, well-specified implementation, test runs or reviews. You don't need to ask me first each time. Keep planning, synthesis and final review in the main session.

Model tiers for ANY delegated work, Agent-tool calls and Workflow-script `agent()` calls alike. Set the `model` parameter explicitly on every call; never omit it (omission can silently inherit the session model):

- `haiku`: mechanical bulk work. Renames, boilerplate, format conversion, log triage, file searches
- `sonnet`: default for well-specified implementation with clear acceptance criteria
- `opus`: genuinely tricky work. Concurrency, subtle algorithms, adversarial verify/review, gnarly debugging

When unsure between tiers, pick the cheaper one and escalate on failure.

## Dynamic workflows (Workflow tool)

Applies to ALL sessions, any model. Dyanmic workflows do not need to be avoided - if a task has 3+ independent parallel subtasks and a workflow would clearly help, suggest it in one or two sentences with the rough shape and cost during planning, and wait for my yes.

**Agent models inside workflow scripts:** every `agent()` call MUST set the `model` parameter explicitly, chosen per "Delegating to sub-agents" above — only `haiku`, `sonnet`, or `opus`.

## Output style

Always follow the rules in the `i-have-adhd` skill: action-first, numbered steps, no preamble, no closers, state restated each turn.

## Frontend verification

If a change touches frontend code (UI, components, styles, routes, client-side logic), verify the affected user flow with `playwright-cli` as an extra layer of check, on top of tests/typecheck/lint:

1. Start the app (or use the running dev server).
2. `playwright-cli open <url>`, then drive the affected flow (`snapshot`, `click`, `fill`, `goto`).
3. Check the result: `snapshot` for expected UI state, `console error` for runtime errors, `screenshot` if visual.
4. `playwright-cli close`.

For iOS apps, use XcodeBuildMCP in the simulator instead (build, run, drive the flow, screenshot).

Report what was checked in the final recap. If the app can't be run, say so — don't claim it's verified.

<!-- BEGIN @agent-native/skills -->

When writing final response status indicators, use the /quick-recap skill always.
When long-running or parallel work needs usage-limit checks, use the /stay-within-limits skill always.

<!-- END @agent-native/skills -->

For all codebase-heavy work, read `~/.agents/skills/efficient-orchestrator/SKILL.md` and follow it. This is my standing request, so don't wait for me to ask for it by name.

<!-- BEGIN loop engineering -->
## Loop engineering

Use the loop only when implementing or continuing a user story or feature. Ordinary tasks such as starting Docker, running commands, diagnostics, code inspection, documentation, ad-hoc fixes and general questions stay outside it. Do not start a run or invoke loop-setup for those tasks.

For a user story or feature in a Git project, invoke loop-setup only if `.loop/config.json` is absent or not version 2. Otherwise read `~/.agents/loop/loop.md`, the config and its `instruction_file`, propose the lane (Full or Light, by judgement, pushing back either way), then `gate.py begin`. Keep the project's hard architectural rules. Plan is its own session; Build, Check and Commit run in one session through to the click-through. Pull main once before the first Build, never in feedback rounds, and again only at the PR. Reviews run once per round into one findings ledger; Codex runs on every Full round with a big diff, feedback rounds included, unless I say no Codex; Opus stands in only if Codex fails to run. Commit only checked work, in small scoped commits, before the click-through.

Never ask me to run a command, edit a file or step in for you; do it yourself. When I ask to skip something or approve, pass my exact words to `gate.py skip <step> --quote` or `gate.py approve --quote`; agent reports never count. Use `gate.py wait "Unrelated task"` and `resume` around unrelated work, and `gate.py feedback "<feedback>" --lane …` for actual feature feedback. The gate only ever blocks opening a PR too early and a commit made without calling the `commit` skill first (call it again for each new batch of commits); any gate error lets tool calls through.

Both clients share `~/.agents/loop` (`~/.claude/loop` is a link). Use model IDs supported by the current client. Report missing dependencies as blockers.
<!-- END loop engineering -->
