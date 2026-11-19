---
name: code-walkthrough
description: >-
  Explain a finished story at a high level: how the pieces (screens, services,
  files) connect to meet each group of acceptance criteria, and how to show it
  at a sprint demo. Writes a demo walkthrough doc, then walks the user through
  it one segment at a time. Pass `deep` for code-review prep: an HTML
  explainer, then explain-back and quiz per chunk. Use
  when the user wants to understand, present or defend a story they shipped.
---

# Code walkthrough

Goal: the user can demo the story and answer "how does this work?" for any acceptance criterion (AC) by naming the pieces and how they connect. They don't need to know what each line does.

Default is **overview** mode (below). If the user passes `deep`, read and follow [deep.md](deep.md) instead.

## 1. Gather

- Story ID, title and ACs: from the spec (`.local-docs/specs/sprint-<n>/<ID>.md`).
- The change: the story's commits (`git log --oneline`, `git diff --stat <base>..HEAD`).
- The step-4 click-through, if there is one (`.local-docs/walkthroughs/sprint-<n>/<ID>.md`). Reuse its setup and "Try it" steps.
- Read each changed source file just far enough to know its job in the flow. Skip lockfiles, CSS and generated files. Read tests only to say which AC they prove.

Done when: every AC maps to the files that make it happen.

## 2. Group the ACs into demo segments

- A **segment** is a run of ACs you can show in one smooth stretch of the demo, using the same screen, data or flow. Aim for 2–4 segments per story.
- Order the segments the way the demo would run: setup → happy path → edge cases → failures.
- If an AC can't be seen on screen (e.g. labels stored in the search database), put it in the segment where it happens and add a "show the evidence" step (a `curl` command or a database view).

Show the user the segment list (one line each: name + ACs) before writing.

## 3. Write the demo walkthrough

Save to `.local-docs/walkthroughs/sprint-<n>/<ID>-demo.md`. Sections, in order:

1. **The story in brief:** 3–4 sentences. Who it's for, the problem, what's different now.
2. **Big picture:** one diagram of the whole flow. Boxes are screens and services, and each arrow is labelled with what passes along it. 5–8 boxes at most.
3. **The pieces:** a table of file | its job in one line | segments it serves. Group the rows by service. Mark files that are a teammate's code we only call.
4. **One section per segment**, each with:
   - **ACs covered:** IDs plus short text.
   - **Demo script:** numbered steps, each one *do → see → say*. "Say" is one line for the audience.
   - **How it works:** 3–6 numbered steps that trace the flow through the pieces ("the screen sends X to the gateway → the gateway checks Y and saves Z → the worker picks it up…"). Name the file in each step. No line numbers or code snippets.
   - **Why it's built this way:** 1–3 choices. Each says what we chose, what the alternative was, and what would break without it.
   - **Likely questions:** 2–3 questions, each with a one-line answer.
5. **Limits:** what isn't handled, what the demo avoids on purpose, and untested paths. Be honest.
6. **Demo-day Q&A:** 6–8 questions across the whole story, each with a one-line answer.

Style: follow /i-have-adhd. Use plain English and define each technical term the first time it appears. Link file names. Go down to function level only when that function *is* the key idea of the segment.

Done when: the file is saved and every AC appears in exactly one segment.

## 4. Walk it through in chat

- Each turn covers one segment. Summarise its path through the big picture diagram and its "How it works" steps. Then ask 2 questions a tutor might ask at the demo ("What happens if the LLM returns a label we don't allow?"). Stop and wait.
- When the user answers, say what's right. Fix anything wrong in one line, then give the one-line answer to say at the demo. Add corrected misunderstandings to that segment's "Likely questions".
- If the story changed during step-4 feedback, cover what changed and why in the segment it affected. A reviewer may ask why the code differs from the spec.

Done when: every segment has been walked, the doc is updated and the user has a link to it.
