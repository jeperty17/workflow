# Code walkthrough — deep mode (code-review prep)

Goal: the user can explain and **defend** every file of the story in their own words before the code review. You teach through an HTML explainer, then check their understanding one chunk at a time until it is right.

The flow:

1. Scope → 2. Write the **learning explainer** (HTML) → 3. Explain-back loop, one chunk at a time → 4. Quiz → 5. Tests chunk → 6. Write the **review explainer** (HTML).

## 1. Scope

- Find the story's commits (`git log --oneline --grep <ID>`, `git diff --stat <base>..HEAD`), or use the files the user names. Read the spec (`.local-docs/specs/sprint-<n>/<ID>.md`) for the acceptance criteria (ACs).
- Keep source files and tests. Drop lockfiles, CSS, generated files and docs.
- Explain the code **as it is now** on the current branch, since the story may be a week old. For each file, check `git log <story-commit>..HEAD -- <file>`. If it changed after the story, say what changed and why, and flag it in the explainer.
- Read every kept file in full. Tag each file as **ours** (written for this story) or **called** (a teammate's code that we only call or lightly touched).

Done when: every kept file has been read and tagged, and every AC maps to the files that make it happen.

## 2. Write the learning explainer

Group the files into 3–5 **chunks** in the order a request flows (e.g. screen → client API; route → service → helpers; worker → pipeline). Use 2–4 files per chunk. Tests come last, as their own chunk.

Save the explainer to `.local-docs/explainers/<ID>-learn.html` and open it with `open <path>`. Keep it a local file and don't publish it, because the user reads it beside the code in their editor. Write every chunk now, before the loop starts. It should take about 20–30 minutes to read.

### Page layout (laptop screen, use the width)

- **Left sidebar (sticky):** a table of contents with one entry per chunk, plus the glossary.
- **Top:** the story in 3 sentences (who it's for, the problem, what's different now). Below that, the **big-picture diagram**: the whole flow with 5–8 boxes, each arrow labelled with what passes along it, and each box tagged with its chunk number. Then the roadmap: one line per chunk.
- **One section per chunk:**
  1. **Where we are:** the big-picture diagram again, small, with this chunk's boxes highlighted.
  2. **The key idea:** one sentence that names the main design choice to defend.
  3. **Chunk diagram:** how this chunk's files call each other. For the heart of the flow (a function with branches or ordered steps), add a state diagram or a step table (step | what | why).
  4. **Per file:**
     - **What it does:** 1–2 lines. For a file with several parts, a table: part | line link | what it does.
     - **Code ↔ plain English:** for each key function, a two-column block. The real code goes on the left and a plain-English line for each step goes on the right. Copy snippets exactly with `sed -n 'a,bp'` and never retype them, so the user can find them in the file. Keep each snippet to 15 lines or fewer, and show `…` for skipped lines.
     - **Why it's built this way:** numbered "defend this" points. Each one gives the choice, the alternative and what would break without it. These matter most.
     - **How it links:** what calls this file, and what it calls.
     - **Called** code gets 2–3 lines saying what it does and who owns it. The user only defends the boundary: what we pass in and what we changed.
  5. **Worked example:** one concrete run through the chunk with real-looking inputs ("3 files, one click: …").
  6. **Explain it back:** the prompt the user answers in chat ("Without looking, explain how a new upload reaches the worker and what happens if Redis is down"). Below it, a collapsed `<details>` **checklist** of the points a full answer covers. The user opens it only after answering.

### Making it easy to take in

- **Jargon:** unpack every technical term the first time it appears, including terms from earlier sprints that the user may have forgotten. Wrap the term in a hover tooltip, and add it to the sidebar glossary as a one-line plain definition plus one everyday comparison. Give each concept its own comparison and don't reuse them.
- **Text density:** a paragraph is at most 3 sentences. When something is a flow, a structure or a comparison, show it as a diagram or a table instead of prose.
- **Diagrams:** draw them as inline SVG or HTML/CSS boxes and arrows, so the page works offline. Label every arrow. Before saving, check each label and arrow against the code, because a wrong diagram looks just as convincing as a right one.
- **Line links:** use `vscode://file/<absolute path>:<line>` so a click opens the code in the editor. Show the link text as `file.ts:42`.
- **Look:** one self-contained file with no build step. Use the system font, a 16–17px body and generous line height. Use one accent colour, plus a soft tint per chunk that matches its boxes in the diagrams. Use a code font for code. Use a light theme only (white background, soft tints), even when the system is in dark mode. Leave plenty of white space, but let text and tables fill the main column's full width (no narrow max-width on paragraphs).
- **Honesty:** add a "Gaps" note to each chunk covering untested paths, environments that were never run and catch-all branches.

Done when: the file is saved and opened, every kept file appears in exactly one chunk, every snippet matches its file, and every chunk ends with an explain-back prompt and a checklist.

Then tell the user the chunk order and ask them to start with chunk 1. Stop and wait.

## 3. Explain-back loop (one chunk per turn)

The user reads the chunk beside the code, then explains it in chat without looking (explaining from memory shows what they really know).

Grade it against the chunk's checklist:

- **Right:** list the parts they got right, briefly.
- **Wrong or fuzzy:** correct each one precisely and point to the line link that proves it. When they have merged two different cases (a failure vs a crash, one data store vs another), show the two side by side in a small table.
- **Missing:** name the checklist points they left out.
- **Say this at the review:** one line they can use.

If anything was wrong or missing, ask them to explain only those parts again, then grade that answer the same way. Repeat until the explanation covers the whole checklist with no errors. Write each correction down as a **trip-up** (what they said | what's true | why) for step 6.

Done when: the user's explanation of the chunk is fully correct.

## 4. Quiz the chunk

Once the explain-back is correct, ask 3 questions in chat, one at a time. Hide the answers until they reply. Ask about application, not definitions:

- **Scenario:** "We now need X. Which files change, and why?"
- **Failure:** "Y fails halfway through. What does the user see, and what is left in the database?"
- **Trace:** "Which line makes Z happen?"
- **Defend:** "Why X instead of Z?"

Grade each answer the way step 3 does. Record any miss as a trip-up. Then move on to the next chunk.

Done when: all 3 questions are answered correctly, after corrections if needed.

## 5. Tests chunk

Run it through steps 3–4 like the other chunks. The learning explainer's tests section covers:

- **Fake** (a stand-in for a real service, also called a mock): define it once, then say what each test file fakes.
- **Per test group:** what it proves, in plain words, tied to the AC it covers.
- **Not covered:** what no automated test proves.

Done when: the user can say what each test group proves and what isn't covered.

## 6. Write the review explainer

After the last chunk, write `.local-docs/explainers/<ID>-review.html` from the whole session, then open it. It is for revising before the code review, so it should take 30–60 minutes to read. Use the same layout and style as the learning explainer.

Include:

1. **Story at a glance:** ID and title, commits covered, the problem solved, the big-picture diagram and the AC → files map.
2. **Code by chunk:** a shorter version of each learning chunk. Keep the diagrams, the key code ↔ plain-English blocks and the "defend this" points. Flag any code that changed after the story.
3. **Where you tripped up:** every trip-up from steps 3–5, as what they said | what's true | why. Put this section near the top, because it is the part most worth re-reading.
4. **Quiz again:** every quiz question with its answer hidden in a collapsed `<details>`, so the user can test themselves again.
5. **Tests at a glance:** what each group proves, what it fakes, which AC it covers, and the gaps.
6. **Reviewer Q&A:** 8–10 likely questions with short answers, including the weak spots, assumptions and trade-offs.

Record only what happened in the session. Mark unanswered questions as unanswered and never invent answers for the user. Read the file back to check it against the session, then link both HTML files.

Done when: the review explainer is saved, checked and opened, and the user has links to both files.
