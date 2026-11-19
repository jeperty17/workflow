# UI taste checklist
Rules from past click-through feedback. Builders design with these; reviewers check against them. Append new rules when feedback reveals a new one. [xN] = times it came up.

## Layout & spacing
- No large blank regions: panels, detail views, dropdowns and rows fill the space they have; fields do not wrap onto a second row while space sits empty beside them. [x7]
- Text lines, subtitles and answers use the full available width; nothing wraps early while the right half of the container is empty. [x4]
- Show only what the user needs to act: drop stats, counters, columns and fields that do not help the next step (e.g. summary boxes above a list, redundant country or name columns). [x7]
- Keep gaps between headings, lists and panels tight and consistent; no oversized gaps before or after a section header, and no wide margins around a side panel. [x3]
- Long lists get pagination, tabs or grouping so the page does not grow without end. [x3]
- Long names or values never push a button or field onto the next row; test with the longest realistic content and let row actions use free space. [x3]
- Secondary detail (edit history, extra actions) sits behind one click instead of showing by default. [x2]
- Keep content dense enough that a useful amount is visible before the page ends; shrink type or padding before adding scroll. [x2]

## Alignment
- Table headers line up with their column content; centre a status or actions header over its centred cells. [x4]
- Status badges are centred in their column, not flush left. [x4]
- Toasts sit centred on their anchor with no horizontal drift. [x2]
- Sidebar item text aligns with its section heading. [x1]
- Placeholder and loading messages have padding and align to the content grid. [x1]
- Row-level icons such as expand arrows are centred to the whole row. [x1]
- Tables: the first (name) column is left-aligned, header and content; every other column is centred. "Centre the columns" never includes the first one. [x1]

## Colour & contrast
- Hover colour depends on the surface behind it: grey hover on white, white hover (with a hairline ring) on grey, a white veil on navy. A hover that matches its background is invisible. [x1]
- Every button's fill or border contrasts with the surface behind it; a button must never blend into the background, including disabled ones. [x4]
- The area the user must act on (a decision box, a focal field) stands out through contrast, weight or tint. [x3]
- Destructive actions and states (withdraw, delete, withdrawn badge) use a danger tone, distinct from neutral buttons. [x3]
- Attention states (needs review, unconfirmed, warnings) use a saturated colour that pops, not a dull one. [x3]
- Highlights on source text are yellow and clearly visible; no grey, and no light-blue/dark-blue pairings that are hard to read. [x3]
- Use brand colour in moderation: faint tints on surfaces and a hint in the sidebar, not plain white everywhere and not heavy dark fills. [x4]
- Related badges share one colour family; do not give sibling statuses unrelated colours. [x1]
- Two danger-toned buttons never sit side by side; differentiate by weight or position. [x1]

## Typography
- Key facts are bold or larger: counts, timestamps, document names, totals. [x6]
- Headings are visibly larger and bolder than the items beneath them. [x1]
- Body type is not oversized; keep font sizes proportionate to the layout. [x1]
- One font and style system per component; dialogs do not mix fonts from different design systems. [x1]
- Long answers use basic formatting (bold names, paragraphs, tables that wrap). [x2]

## Buttons & controls
- Every control does something; remove chevrons, toggles or buttons that only hide text or have no effect. [x2]
- Input type matches the data: year fields are numeric and min/max are enforced on typing, fixed choices are dropdowns. [x3]
- Option lists have no duplicates and cover the real values the user has. [x2]
- Use the app's own components, not browser-native selects or autocomplete lists, so controls look uniform. [x3]
- Blocked actions look disabled from the start (visible border or lock) and say why up front, not after the user has typed. [x2]
- State-changing actions confirm in a dialog, and permanent delete requires typing a confirmation word. [x3]
- Frequent actions are visible; only rare ones go in a menu, and the menu trigger is obvious (a bare "..." is easy to miss). [x2]
- A status badge that triggers an action is itself the button, not a separate adjacent button. [x1]
- Clicking the logo or product title returns to home or a new chat. [x1]
- Search comes first above the filters on a list. [x1]
- The same action uses the same button style everywhere. [x2]

## Badges & status
- Show one status per item; never show contradictory ones together (Complete plus Needs review). [x2]
- No badge that states the obvious (an "AI answer" badge, a repeated "0 of 1" count). [x4]
- Skip decorative icons, dots and chips on statuses; plain text beats an AI-looking pill. [x3]
- Mark the exact field that needs attention with a warning symbol, not only a word. [x2]
- Navigation shows a count of items needing attention. [x1]
- Different quotes from one source carry different citation labels, and citations attach only to text taken from a source. [x2]

## Feedback (toasts, loading, errors, empty states)
- Answers stream in at a steady pace, character by character, never sentence by sentence or in bursts. [x4]
- Errors are plain language with no codes, raw JSON, system terms or names of things the user has never seen. [x4]
- Toasts sit at the bottom, are compact, and fade out instead of vanishing. [x3]
- Every completed action (save, create, delete) gives a toast naming the item. [x2]
- Loading shows no blank gap before content, and revisiting a heavy view (PDF) does not reload it or flash while buffering. [x3]
- An empty or "not found" result is a normal reply with a next-step action, not a boxed alert. [x2]
- A first-time user sees what to do first; do not open on add-item buttons. [x1]
- Finished items age out of working lists; do not keep old completed rows forever. [x1]
- Flag problems before submit, not only after. [x1]

## Copy
- Copy reads naturally: no run of short literal sentences; use a comma, put names on their own line. [x4]
- Keep text short; replace multi-line explanations and plain-text prerequisites with a help icon or a visual cue. [x4]
- Chatbot replies are conversational and varied, not fixed templates, and end with a relevant follow-up. [x4]
- Use only terms the user knows; do not mention services or features that do not exist in the product. [x2]
- Button and field labels say what will happen (an unclear "Get AI proposal" fails); optional hints go in parentheses. [x3]
- Cap long name lists with "and N more". [x1]

## Behaviour
- State survives navigation and refresh: chat replies, the last-open tab, the current record and unsent rows do not reset. [x4]
- A new item appears immediately in the current view, not only after switching views. [x1]
- Auto-run helpful actions (such as suggesting a category) instead of hiding them behind an unclear button. [x1]
- Edit in a modal dialog with Save and Cancel, not in place. [x1]
- Clicking an item's title opens its details. [x1]
- A sort control names the current order on the button and marks the sorted column; a bare sort icon hides what it is doing. [x1]
- Lists sort predictably (A to Z) within groups. [x1]
- Answers covering several sources give each source its own paragraph and offer more rather than stopping at one. [x2]
- Status is a coloured icon on the right of its row (green tick, spinner, red cross), not a word. [x1]
- Items that need the user's action carry a warning icon and colour, distinct from data colours like severity. [x1]
- A blocked action is greyed out and can't be clicked; hovering, focusing or tapping it explains why in a small box beside it. No error after a click and no notice that has to be closed. (Replaces "blocked actions explain why in red near the button".) [x2]
- Every completed action (save, create, bulk create) confirms with the app's toast, consistently. [x1]
- Back always returns to the screen you came from and reuses the shared back control. [x1]

## Mobile
- Narrow layouts never let a dropdown or panel cover the field it controls. [x1]
- Every page is checked at phone width while its UI is built. [x2]
- Side panels adapt on smaller screens (show the passage view, reduce margins). [x1]
- Labels beat counts: a narrow toolbar button keeps its text before any count. [x1]
