# Skills index

Every skill we use, one line each: what it's for and when to reach for it. Grouped the same way as the folders here.
**Loop phase** names where the [loop](../loop/README.md) calls the skill; blank means you call it yourself when it fits.

Jump to: [Design](#design) · [Motion](#motion) · [Git and delivery](#git-and-delivery) · [Quality](#quality) · [Agent habits](#agent-habits) · [Loop](#loop) · [Plugin skills](#plugin-skills-claude-code-only)

## Design
Making screens look and feel right. Folder: [`design/`](design/)

| Skill | Use it when… | Loop phase | Source |
|---|---|---|---|
| [`impeccable`](design/impeccable/) | You're touching any frontend UI: design, redesign, critique, audit, polish, theme, UX copy, accessibility, responsive. The whole design lifecycle in one skill. | Build, Check | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) |
| [`apple-design`](design/apple-design/) | You want Apple's interface and motion principles on the web: type, materials, springs, restraint. | Build | [emilkowalski/skills](https://github.com/emilkowalski/skills) |
| [`mobile-native`](design/mobile-native/) | A screen must feel right on a phone: sticky hovers, tap flashes, the 100vh bug, inputs that zoom, safe areas. | Build | [emilkowalski/skills](https://github.com/emilkowalski/skills) |
| [`web-design-guidelines`](design/web-design-guidelines/) | You want UI code checked against the Web Interface Guidelines (accessibility, forms, focus, motion). | Check | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) |
| [`break-ui`](design/break-ui/) | You want to stress-test a screen with worst-case data (long names, empty lists, huge counts) behind a demo toggle. | Check | [emilkowalski/skills](https://github.com/emilkowalski/skills) |
| [`emil-design-eng`](design/emil-design-eng/) | You want polish and interaction details judged against Emil Kowalski's design-engineering bar. | | [emilkowalski/skills](https://github.com/emilkowalski/skills) |
| [`design-taste-frontend`](design/design-taste-frontend/) | You're building a landing page or marketing site and want it not to look templated. | | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| [`redesign-existing-projects`](design/redesign-existing-projects/) | You're upgrading an existing site to premium quality: audit first, then fix without breaking things. (Upstream folded this into `design-taste-frontend`; this is the last version.) | | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| [`prototype`](design/prototype/) | One component's feel is the open question: builds 3–5 real versions behind an in-app picker to flip through. Manual only. | Plan (optional) | [emilkowalski/skills](https://github.com/emilkowalski/skills) |
| [`pick-ui-library`](design/pick-ui-library/) | You're about to hand-roll a hard widget (toasts, command menu, virtualised table, drag and drop) and want a trusted library instead. Manual only. | | [emilkowalski/skills](https://github.com/emilkowalski/skills) |
| [`ip-as-logo`](design/ip-as-logo/) | You want a simple, cute mascot character for a product: proposes three directions, then generates six candidates. Needs a top-tier image model (GPT Image 2, Nano Banana Pro/2, Seedance 5.0 Pro). | Plan (optional) | [s1dashu/ip-as-logo-skill](https://github.com/s1dashu/ip-as-logo-skill) |
| [`ask-sonner`](design/ask-sonner/) | You're adding, styling or debugging toasts with Sonner. | | [emilkowalski/skills](https://github.com/emilkowalski/skills) |

## iOS
Native iPhone apps in SwiftUI. Folder: [`ios/`](ios/). For the simulator (build, run, tap, screenshot) use the **XcodeBuildMCP** MCP server ([getsentry/XcodeBuildMCP](https://github.com/getsentry/XcodeBuildMCP)), the iOS stand-in for `playwright-cli`. Web-only skills (`web-design-guidelines`, `mobile-native`, `playwright-cli`, `animation-performance`, the design lint) don't apply to iOS.

| Skill | Use it when… | Loop phase | Source |
|---|---|---|---|
| [`swiftui-pro`](ios/swiftui-pro/) | You're writing or reviewing SwiftUI: modern APIs, design, navigation, accessibility, performance. The main SwiftUI rulebook. | Plan, Build, Check | [twostraws/SwiftUI-Agent-Skill](https://github.com/twostraws/SwiftUI-Agent-Skill) |
| [`swiftui-expert-skill`](ios/swiftui-expert-skill/) | You need SwiftUI animation, transitions, state flow or Liquid Glass detail. Build-check its samples; some don't compile. | Build, Check | [AvdLee/SwiftUI-Agent-Skill](https://github.com/AvdLee/SwiftUI-Agent-Skill) |
| [`swift-testing-pro`](ios/swift-testing-pro/) | You're writing or reviewing Swift Testing tests. | Build, Check | [twostraws/Swift-Testing-Agent-Skill](https://github.com/twostraws/Swift-Testing-Agent-Skill) |
| [`swift-concurrency`](ios/swift-concurrency/) | Async work, actors, Sendable, data races, Swift 6 warnings. | Build, Check | [AvdLee/Swift-Concurrency-Agent-Skill](https://github.com/AvdLee/Swift-Concurrency-Agent-Skill) |
| [`widgetkit`](ios/widgetkit/) | Home Screen, Lock Screen widgets and Control Center controls. | Plan, Build | [dpearson2699/swift-ios-skills](https://github.com/dpearson2699/swift-ios-skills) |
| [`app-intents`](ios/app-intents/) | Siri, Shortcuts, Action button and widget actions. | Plan, Build | [dpearson2699/swift-ios-skills](https://github.com/dpearson2699/swift-ios-skills) |
| [`ios-accessibility`](ios/ios-accessibility/) | VoiceOver, Dynamic Type and accessibility audits. | Build, Check | [dpearson2699/swift-ios-skills](https://github.com/dpearson2699/swift-ios-skills) |

## Motion
Deciding what moves, how, and what shouldn't. Folder: [`motion/`](motion/)

| Skill | Use it when… | Loop phase | Source |
|---|---|---|---|
| [`find-animation-opportunities`](motion/find-animation-opportunities/) | You're planning UI and want the few places motion genuinely helps, plus what must not move. Read-only. | Plan | [emilkowalski/skills](https://github.com/emilkowalski/skills) |
| [`animate`](motion/animate/) | You're building one animation: whether it should exist, its purpose, properties, curve, duration, interruption and exit. Writes the code. | Build | [emilkowalski/skills](https://github.com/emilkowalski/skills) |
| [`animation-performance`](motion/animation-performance/) | An animation stutters, or you're animating something costly (blur, big areas, many rows). | Build (when needed) | [emilkowalski/skills](https://github.com/emilkowalski/skills) |
| [`review-animations`](motion/review-animations/) | You want motion code reviewed strictly against Emil's bar. Manual only. | | [emilkowalski/skills](https://github.com/emilkowalski/skills) |
| [`improve-animations`](motion/improve-animations/) | You want a whole-app motion audit that produces fix plans for other agents. | | [emilkowalski/skills](https://github.com/emilkowalski/skills) |
| [`remove-animations`](motion/remove-animations/) | The app feels slow or over-animated: find and remove motion it doesn't need. | | [emilkowalski/skills](https://github.com/emilkowalski/skills) |

## Git and delivery
Committing, opening PRs, and explaining what shipped. Folder: [`git-and-delivery/`](git-and-delivery/)

| Skill | Use it when… | Loop phase | Source |
|---|---|---|---|
| [`commit`](git-and-delivery/commit/) | You're committing: short imperative subject with a `[story-ID]` prefix, one intent per commit, then push the feature branch. | Commit | ours |
| [`pr`](git-and-delivery/pr/) | You're opening a PR: merges the latest main first, then writes Intent / What changes / How it works / Decisions. | Finish | ours |
| [`backlog-rewrite`](git-and-delivery/backlog-rewrite/) | A story is done or changed: rewrites its user story and acceptance criteria from what was actually built. | Finish | ours |
| [`code-walkthrough`](git-and-delivery/code-walkthrough/) | You want to understand and defend code you shipped, chunk by chunk, with self-check questions. | | ours |
| [`visual-recap`](git-and-delivery/visual-recap/) | You want a PR or diff turned into a visual summary (diagrams, file maps, annotated changes). | | [BuilderIO/skills](https://github.com/BuilderIO/skills) |
| [`gh-stack`](git-and-delivery/gh-stack/) | You're managing stacked branches and PRs with the `gh stack` extension. | | [github/gh-stack](https://github.com/github/gh-stack) |

## Quality
Proving work is right before calling it done. Folder: [`quality/`](quality/)

| Skill | Use it when… | Loop phase | Source |
|---|---|---|---|
| [`verification-before-completion`](quality/verification-before-completion/) | You're about to say "done", "fixed" or "passing": run the checks first; evidence before claims. | Check | [obra/superpowers](https://github.com/obra/superpowers) |
| [`receiving-code-review`](quality/receiving-code-review/) | You've got review findings: verify each one technically before fixing; no blind agreement. | Check | [obra/superpowers](https://github.com/obra/superpowers) |
| [`playwright-cli`](quality/playwright-cli/) | You need to drive a real browser: open, snapshot, click, fill, check console errors, screenshot. | Check | [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli) |
| [`read-the-damn-docs`](quality/read-the-damn-docs/) | You're working with a third-party API, library or SDK: look up current docs instead of trusting memory. | | [BuilderIO/skills](https://github.com/BuilderIO/skills) |

## Agent habits
How the agent spends money, reports status, hands over and writes. Folder: [`agent-habits/`](agent-habits/)

| Skill | Use it when… | Loop phase | Source |
|---|---|---|---|
| [`efficient-orchestrator`](agent-habits/efficient-orchestrator/) | You ask for it by name, on an expensive model: cheaper subagents do research, coding and tests; judgement stays with the main model. It never starts itself; for automatic use, tell your instruction file to read and follow it (see [CLAUDE.global.md](../CLAUDE.global.md)). | any phase, on request | [BuilderIO/skills](https://github.com/BuilderIO/skills) |
| [`stay-within-limits`](agent-habits/stay-within-limits/) | A long or parallel task could hit the 5-hour or weekly usage cap: check usage between waves. | | [BuilderIO/skills](https://github.com/BuilderIO/skills) |
| [`quick-recap`](agent-habits/quick-recap/) | You want every answer to end with a red/yellow/green status block. | | [BuilderIO/skills](https://github.com/BuilderIO/skills) |
| [`handoff`](agent-habits/handoff/) | A session is getting long: write a handoff doc so a fresh agent can continue. | | [mattpocock/skills](https://github.com/mattpocock/skills) |
| [`humanizer`](agent-habits/humanizer/) | Text sounds AI-written: rewrite it in the writer's voice without changing what it says. | | [blader/humanizer](https://github.com/blader/humanizer) |

## Loop
Lives with the loop, not in this folder: [`loop/core/loop-setup/`](../loop/core/loop-setup/)

| Skill | Use it when… | Loop phase | Source |
|---|---|---|---|
| [`loop-setup`](../loop/core/loop-setup/) | A project has no `.loop/config.json` yet, or you want to change how the loop runs there. | Setup | ours |

## Plugin skills (Claude Code only)
Installed by Claude Code's plugin manager, not stored here. The list with versions is [`plugins.json`](plugins.json). Called as `plugin:skill`.

| Plugin | What it gives you | Skills we use most | Loop phase |
|---|---|---|---|
| [`mattpocock-skills`](https://github.com/mattpocock/skills) | Planning and engineering skills | `grilling` (stress-test a plan), `domain-modeling` (terms and decisions), `to-spec` and `implement` (manual only: read their SKILL.md), `tdd`, `code-review`, `diagnosing-bugs` | Plan, Build, Check |
| [`ponytail`](https://github.com/DietrichGebert/ponytail) | "Smallest change that fully works" mode | `ponytail` (while building), `ponytail-review` (over-engineering review), `ponytail-audit` | Build, Check |
| [`claude-mem`](https://github.com/thedotmack/claude-mem) | Memory across sessions | `mem-search` (did we solve this before?), `handoff`, `smart-explore` | |
| [`i-have-adhd`](https://github.com/ayghri/i-have-adhd) | Answer-first output: lead with the action, numbered steps, no filler | always on | |
| [`typescript-lsp`, `pyright-lsp`](https://github.com/anthropics/claude-plugins-official) | Code navigation for TypeScript and Python | | |
