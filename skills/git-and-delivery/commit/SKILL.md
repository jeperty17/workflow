---
name: commit
description: Write, make and push git commits. Use when committing changes.
---
Look at the staged changes and recent `git log`, then commit, then push the branch so the commit shows on GitHub (`git push`, or `git push -u origin <branch>` if it has no upstream yet). Push only feature branches: if on `main`, commit and stop, and say so. If the push is rejected, report why and leave the fix to the user.

Rules:
- Subject: imperative, under 60 characters, says what changed. Start with the user story ID in brackets if there is one ("[IN-02] Parse clause numbers into a tree")
- Body: only if the why isn't obvious from the subject. 1 to 3 plain sentences. No bullet list of files.
- Plain, simple English. If a technical term is needed, make it obvious from context or use a simpler word.
- One intent per commit. If the changes hold two intents, split them into two commits.
- When working test-first, commit each finished behaviour (its test and its code together) as one commit.
