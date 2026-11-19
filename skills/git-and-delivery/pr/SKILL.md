---
name: pr
description: Merge the latest main into the branch, then open the pull request with a description that conveys intent and how the change works. Use when opening or updating a PR.
---
## Before opening: merge the latest main

Never open a PR that conflicts with main or wasn't tested against it.

1. `git fetch origin`, then merge the base branch into this branch: `git merge origin/main` (or the repo's base).
2. Resolve any conflicts keeping both sides' intent (a teammate's work is never dropped). Then rerun the project's CI checks (lint, formatting, tests and build; in a loop project, `gate.py check`, which reruns every package the merge changed) and fix what breaks.
3. Push, and confirm `git merge-base --is-ancestor origin/main HEAD` succeeds. Only then open the PR.
4. If a conflict needs a product decision, stop and ask instead of guessing.

## Write the description

Read the spec or user story this branch implements, then the diff. Write the PR:

## Intent
1 to 3 sentences: what this PR gives the user or system, and why.

## What changes
Up to 5 short bullets describing behaviour, not files.

## How it works
Walk through the change in the order data flows through it, one line per key file or function: what it does and why it's built that way. Only the pieces a teammate would need to follow the logic, not every file touched.

## Decisions
Only non-obvious choices a teammate would ask "why?" about, one line each.

Rules:
- PR title starts with the user story ID in brackets if there is one, e.g. "[IN-02] Preserve section and clause structure in parsed reports".
- Plain, simple English with short sentences. Explain any technical term in a few words the first time it appears.
- Leave out any section with nothing real to say.
- No checklists, no test output, no mention of tools or AI. List files only inside "How it works", and only the key ones.
- A teammate should understand the intent in 30 seconds and the logic in 2 minutes.
