---
name: backlog-rewrite
description: Rewrite a finished (or changed) user story and its acceptance criteria from what was actually built — spec, commits, PR, feedback — into simple, clear, concise backlog text, and put copy-paste blocks per backlog column into the story's spec. Use when the user asks to rewrite or update a user story, its acceptance criteria or its backlog row, or at the end of a story before the PR.
---

# Backlog rewrite

Turns what a story became into backlog text the user pastes into the backlog themselves. Simple, clear, easy to understand, concise. No web research needed: the best practices are in `PRACTICES.md` beside this file (INVEST, story format, Gherkin, splitting, checklist). Read it first.

## Inputs (read all before writing)

1. The story's spec (e.g. `.local-docs/specs/sprint-<n>/<ID>.md`): goal, decisions, Parked, earlier AC rewrites.
2. What was built: `git log --oneline <base>..HEAD`, the PR description if one exists, and the diff summary (`git diff --stat <base>...HEAD`).
3. The user's feedback during the story (click-through rounds, spec notes) — requirements change as the story evolves; the final text reflects the final behaviour, not the first draft.
4. The original backlog row (VETTED tab or equivalent). If the Drive tools are missing in this session, read it through a fresh session: `claude -p "<what to read>" --model haiku --allowedTools "mcp__claude_ai_Google_Drive"`.
5. The project's own story rules if it has them (memory notes, CLAUDE.local.md). They win over this file.

## Write

- **Story:** "As a <real role>, I want <one goal>, so that <benefit in the user's words>". At most one "and" in the goal. The benefit says why the user cares; delete-test it (if removing it loses nothing, rewrite it).
- **Acceptance criteria:** Gherkin, one behaviour each, declarative (outcomes, not clicks or screens), the user's terms, present tense, every Then pass/fail checkable by someone else. Cover what was built, including the edge cases the story handles (failed upload, nothing found, permission). Only criteria a demo can show today. No criteria for things every screen must do (responsive layout, speed) or for obvious UI mechanics (Cancel closes a dialog).
- Reuse the original row's wording where it still fits; change only what the build changed.
- **Story points:** keep the backlog's number unchanged unless the user asks.
- Run the checklist in `PRACTICES.md` §5 on the result and fix what fails.

## Output: copy-paste blocks in the spec

Add (or replace) a section `## Backlog row (paste-ready)` at the end of the spec, with **one fenced block per backlog column**, in the backlog's column order, so each block pastes into one cell. For the IS4108 capstone backlog (VETTED tab) the columns are:

`VETTED ID` · `Epic` · `Title` · `ID: Title` · `Role` · `Goal` · `Reason / Benefit` · `Story` · `Acceptance Criteria` · `Priority` · `Story Points` · `Dependencies` · `Sprint`

- Acceptance Criteria block: each criterion numbered `1) Given …, When …, Then …` on its own line, a blank line between criteria, no group headings.
- Dependencies: describe other stories in words plus ID ("the client page (CP-22)"), never an ID alone.
- Then a short `Changed from the backlog:` list — one line per change and why (for the user, not for pasting).
- Never write a CSV/TSV file; the backlog is edited by hand.

## Reply

Point the user to the section in the spec and list the changes in 3–6 short lines. Don't paste the blocks into the chat unless asked.
