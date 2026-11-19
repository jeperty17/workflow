# Story and acceptance-criteria practices (reference)
Marked (inferred) = my synthesis, not stated by a source. Everything else was read in the sources listed at the end.

## 1. INVEST (Bill Wake)
- Independent: stories overlap little and can be built in any order. Test: can this ship without another open story? Dependencies are sometimes accepted, but name them.
- Negotiable: a story is the essence, not a contract; details are agreed in conversation. Test: does it prescribe screens, fields or tech the team should still decide?
- Valuable: matters to a customer/user; a dev concern is framed as user value. Test: can you say who gains what? Slice vertically through all layers, not one layer at a time.
- Estimable: the team can size it well enough to rank it. Test: could the team give a rough number today? If not, too vague/big: split, or add a time-boxed spike.
- Small: scope is confidently known. Wake: a few person-days to a few person-weeks max; "more than a month" signals unclear scope. Test: fits one sprint?
- Testable: someone could write a test for it. Test: can a stranger decide pass/fail from the text alone? Non-functional needs (speed, usability) must be testable too. If no test can be described, the story is unclear or has no real value.

## 2. User story format
Template (Cohn): "As a [type of user], I [want/need] to [do something], so that [reason/benefit]." It is a thinking aid, not a rule. A story is a reminder to hold a conversation, not the full requirement.
- Role: a real type of user, not "the system" or "the user" when a sharper role exists (e.g. checking account holder). (inferred: "the user" is weak when roles differ)
- Goal: one capability, in the user's words, not a UI control or screen. Agile Alliance warns against equating stories with screens/buttons/use cases.
- Benefit: the value the user gets (NN/g example: "so that I don't have to waste time going to the bank"), not a restatement of the goal and not the solution. Test (inferred): delete the "so that" clause; if nothing is lost, it named no value.
- Common mistakes: a story that is a document; a layer-only slice ("build the API"); a solution in the goal; no real benefit; stories derived from sections of a requirements doc; assuming detail stays fixed (it grows as work nears).
- Non-user work (spike, chore, task) may be better written as a task than forced into the template (Cohn).
- Three Cs (Jeffries): Card (short text), Conversation (adds detail), Confirmation (acceptance tests define done).
- Detail rule: stories near the top of the backlog need more clarity than those low down (Cohn).

### Splitting patterns (Humanizing Work)
1. Workflow steps: simple end-to-end first, then middle steps and special cases.
2. Operations: split "manage X" into create / read / update / delete.
3. Business-rule variations: one story per rule version.
4. Data variations: simple data model first, add types later.
5. Data-entry methods: simple UI first, polished later.
6. Major effort: first story carries the costly shared foundation.
7. Simple/complex: core version first; each variation its own story.
8. Defer performance: working-but-slow first, then meet the speed requirement.
9. Spike: time-boxed investigation, last resort.
- Rules: each piece must still deliver value; avoid splitting only by technical layer (Cohn, Wake); the aim is finishing and feedback, not more backlog items.

## 3. Acceptance criteria in Gherkin
Structure (Fowler): Given = starting conditions; When = the behaviour being specified; Then = expected changes/outcomes. Join several conditions with And.
- Declarative, not imperative (Cucumber): describe intended behaviour and the value, not keystrokes. Good: "When Bob logs in". Bad: visit URL, type name, type password, click button.
- Resilience test (Cucumber): "Will this wording need to change if the implementation changes?" If yes, rewrite.
- No UI mechanics ("click", "button", "dropdown") and no implementation detail in scenario text; keep them in step definitions.
- Short: Cucumber recommends 3-5 steps per example; keep scenarios short and not too many.
- One behaviour per scenario: one When, then the Thens that follow from it. (inferred; Cucumber Gherkin ref does not state it explicitly; closest is grouping under a Rule)
- Then = observable outcomes, checked by query with no side effects (Fowler). Say what the user/system shows or stores, not how.
- Given = context, "typically something that happened in the past" (Cucumber). Tense convention (inferred): Given past/state ("has an open case"), When present ("submits"), Then present/future ("sees", "the case is closed").
- And/But: use for the 2nd+ step of the same type; keywords don't change matching. Use But for contrast ("But no email is sent").
- Background: only shared Givens; keep it under ~4 lines; no complex hidden state.
- Rule keyword: groups scenarios under one business rule. Rule-oriented ACs = a list of plain statements ("A refund over $500 needs approval"); scenario-oriented = concrete examples. Best (inferred): state the rule, then 1-3 examples that illustrate it (this is what Rule + Scenarios do).
- Scenario Outline + Examples table: same behaviour with different data, instead of copy-pasted scenarios.
- How many: enough to cover each rule once plus key edge/error cases; a story with many more than ~5-7 is probably too big (inferred). Cohn: AC may be examples, rules, tests or brief notes; shared understanding matters more than wording.
- Negative/edge cases (inferred): one scenario each for invalid input, missing permission, empty state, boundary value, and failure of a dependency. Write the observable response ("is told the date must be in the future"), not an exception name.

## 4. Other practices
- Ubiquitous / shared language (Cucumber BDD): same domain terms in conversation, docs, stories, ACs and code. Pick one name per concept; do not rename in the ACs.
- BDD cycle: Discovery (talk through examples) -> Formulation (write them as Gherkin) -> Automation (executable tests). Examples come from the user's view and are kept as living documentation.
- Definition of Done (Agile Alliance): a team-wide checklist every increment meets (tested, deployable, documented); stories may add their own done criteria on top. Acceptance criteria are story-specific; DoD is the same for all stories. (the AA page did not define AC or Ready; the split is partly inferred)
- Definition of Ready (inferred, not sourced here): a pre-sprint check that a story is understood, sized, testable and has no blocking dependency. Ready = fit to start; Done = fit to ship.
- Avoid ambiguous words (inferred): fast, easy, intuitive, user-friendly, robust, appropriate, etc. Replace with a measurable threshold or an observable result. Wake: non-functional needs must be testable.
- Keep ACs testable: each Then can be pass/fail checked by someone who did not write it.
- Story points (Cohn): an estimate of effort that reflects amount of work, complexity, risk and uncertainty. Relative to other stories, not a time promise. (I could not fetch Cohn's dedicated points page; the summary came from his user-stories page.)
- Do not change points just because AC wording changes (inferred).

## 5. Checklist (run on a rewritten story + ACs)
1. Role is a specific user type, not "the system".
2. One goal only; no "and" joining two capabilities.
3. Goal states what, not which screen/button/tech.
4. "So that" names user value and is not a restated goal.
5. Story is independent enough, small enough for one sprint, and estimable.
6. Every AC is Given/When/Then with one behaviour (one When).
7. No UI mechanics or implementation detail in any step (resilience test passes).
8. Each Then is observable and pass/fail checkable by someone else.
9. Steps are 3-5 per scenario; shared Givens moved to Background only if short.
10. Happy path plus at least the key negative/edge cases are covered, none duplicated.
11. No vague words (fast, easy, appropriate, etc.); numbers/thresholds are explicit.
12. Terms match the project's glossary; one name per concept.
13. Original intent, existing criteria and points are preserved unless the user changed them.
14. Nothing in the ACs belongs in the Definition of Done (generic tests, docs, CI).

## 6. Worked examples (generic)
### Example A: vague + imperative
Before:
> As a user, I want a fast, easy export button so that I can export.
> AC: Click Export, choose CSV in the dropdown, click Download. The file downloads quickly.

After:
> As a store manager, I want to download my month's orders as a spreadsheet, so that I can reconcile them with accounting.
> Scenario: Export a month's orders
>   Given the manager has 120 orders in March
>   When the manager exports March orders
>   Then a CSV file with one row per order is provided
>   And the file is ready within 10 seconds
> Scenario: Month with no orders
>   Given the manager has no orders in April
>   When the manager exports April orders
>   Then the manager is told there is nothing to export
>   But no file is produced

Why: real role, value-based benefit, no clicks, "fast" became 10 seconds, empty case added.

### Example B: too big, split
Before:
> As an admin, I want to manage users, so that the system is managed.
Problems: "manage" hides four operations; benefit names no value.
After (operations split, each a vertical slice):
> 1. As a team admin, I want to invite a colleague by email, so that they can start work without waiting on IT.
>    Scenario: Invite a new colleague. Given no account exists for ana@x.com / When the admin invites ana@x.com / Then Ana is sent an invitation.
>    Scenario: Already invited. Given ana@x.com has a pending invitation / When the admin invites ana@x.com again / Then the admin is told an invitation is pending / But no second email is sent.
> 2. As a team admin, I want to remove a colleague's access, so that people who left cannot see our data.
> 3. (Role changes, listing: separate stories if still needed.)

## Sources (all read via WebFetch)
- https://xp123.com/invest-in-good-stories-and-smart-tasks/ (Bill Wake, INVEST)
- https://cucumber.io/docs/bdd/better-gherkin/
- https://cucumber.io/docs/gherkin/reference/
- https://cucumber.io/docs/bdd/
- https://martinfowler.com/bliki/GivenWhenThen.html
- https://www.mountaingoatsoftware.com/agile/user-stories (Mike Cohn)
- https://www.agilealliance.org/glossary/user-stories/
- https://www.agilealliance.org/glossary/definition-of-done/
- https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/
- https://www.nngroup.com/articles/user-story-mapping/
- Not obtained: Atlassian user-stories page (nav only), Cohn story-points/splitting blog pages (404). Scrum.org and Specification by Example were not read.
