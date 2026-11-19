# Example: ai-risk-report-generator

The loop as one real project runs it: a university capstone that drafts commercial-property risk reports. It has a React client, a Node API gateway and four Python services. Everything here sits on top of [`../../core/`](../../core/); the core files aren't repeated.

`bin/sync.py` copies these files from the project, so they stay current.

| File | What it adds | Lives in the project at |
|---|---|---|
| [`config.json`](config.json) | Base branch, the skills each phase needs, and six check commands (lint, format, tests, build) for the client, the gateway and four Python services. Each starts with `cd <package> &&`, so the gate only reruns packages that changed. | `.loop/config.json` |
| [`lint.json`](lint.json) | The design lint's map of the app: every screen and its sibling group, seed logins (passwords blanked here), the sidebar toggle, widths 375/1280/1440/1920, Title Case headers, product names the case rule should ignore. | `.loop/lint.json` |
| [`instructions.md`](instructions.md) | The project's own loop rules, copied from its instruction file (`CLAUDE.local.md`). | `CLAUDE.local.md` |

## What this project does beyond the core loop

From [`instructions.md`](instructions.md):

1. **Stories come from a backlog spreadsheet** on Google Drive, read during Plan. They're written as INVEST user stories with Gherkin criteria, and points are person-days.
2. **Paid AI has a hard cap of $20 per story**, agreed in Plan.
3. **Spec folder layout:** `.local-docs/specs/sprint-<n>/<story>/<story>.md`, with a PNG per approved design board in `boards/v1/`. Later rounds only add changed boards (`v2/`, `v3/`).
4. **A queue file** holds stories planned while another one builds.
5. **One idempotent seed script** gets each Full story's test cases.
6. **Screens are checked at four widths**, sidebar open and collapsed.
7. **The click-through runs on the normal local database** via Docker Compose. It never uses a demo database and never wipes data.
8. **Every frontend change uses** `apple-design` and `impeccable` (audit, critique and polish in Check). It must work at 375 px, and React files are split into screens and components.
9. **Code comments follow a house style** written so a reviewer can follow the code from the comments alone.
10. **A demo pack** (run sheet and architecture notes) is written for each sprint demo.

Use it as a template: copy `config.json` into your project's `.loop/` and change the check commands. Better still, let `loop-setup` write one for you.
