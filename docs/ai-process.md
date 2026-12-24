# Built with AI

Dofa was built with an AI coding agent: a person made the product decisions, the agent did most of the execution, and every step was verified before moving on. This page shows the split, what the agent got wrong and how that was caught.

## Tools

| Tool | Used for |
|---|---|
| **Claude Code** (Claude Opus 5.5) in VS Code | Planning, scaffolding, implementation, tests, docs, git commits |
| Claude Code *plan mode* | Producing the implementation plan before any code; the human approved it explicitly |
| Headless Chrome via Playwright (driven by Claude Code) | Clicking through the built app, taking screenshots, checking mobile layout |
| Docker (Postgres 17) | Running the integration suite on a real Postgres server |
| [`CLAUDE.md`](../CLAUDE.md) | Persistent instructions to the agent: readable names, tests for business logic, Swagger on every route, docs layout, small conventional commits |

## Division of work

**Human decisions** (product and judgment):
- Product direction: "the best Google Docs for teams at tech companies", with templates for recurring deliverables and quick diagrams.
- Stack constraint: TypeScript + React, with a real database.
- Approved the plan; picked **Mermaid over Excalidraw** and **viewer/editor roles in the core** when the AI laid out the tradeoffs.

**AI work** (execution, with its reasoning recorded here and in [decisions](./decisions.md)): stack details, architecture, code, tests, verification, documentation.

## Decomposition

The plan ([architecture](./architecture.md)) split the work into commit-sized steps, each verified before moving on:

1. Scaffold the monorepo, Fastify + Swagger, Drizzle schema, PGlite fallback, seed → health test
2. Auth, documents CRUD, access control, sanitizer, sharing → unit + integration tests
3. File import (.txt/.md/.docx) → unit + endpoint tests
4. React app: login, list, editor, autosave, share dialog → hook tests + browser walkthrough
5. Deploy blueprint, Postgres parity check
6. Docs (written alongside, finalized at the end)
7. Templates, then Mermaid diagrams (differentiators, after the core is deployed)

## Key prompt (translated from Portuguese)

*"Implement the core first; all basic features must exist. TypeScript and React for back and front; we need a database. Focus on what teams at tech companies value: file presets (feature presentation for a client, update for management, feature planning) and quick diagrams like Excalidraw."*

The agent answered with a plan: stack, data model, API, order of work, two open product questions (diagram engine, sharing roles) and what it would cut first.

## Where AI materially sped things up

- **Boilerplate with intent:** Zod schemas that serve as validation, types and OpenAPI at once; consistent error contract across 13 routes.
- **Test scaffolding:** an end-to-end sharing scenario (17 ordered steps through HTTP + SQL) and a `.docx` fixture built in memory with JSZip instead of committing binary files.
- **Verification loop:** the agent built the app, drove a real browser through the main flow and read its own screenshots, which caught a layout bug a human would only spot on a phone.
- **Docs and diagrams:** the ER diagram is generated as an SVG with the draw.io model embedded, so it renders on GitHub and stays editable.

## What was changed or rejected

| AI output / idea | What happened | Why |
|---|---|---|
| Writing code from memory for brand-new library majors (TypeScript 7, Zod 4, fastify-type-provider-zod 7, TipTap 3) | Corrected course: read the installed packages' READMEs and `.d.ts` files before writing integration code | Avoids confidently wrong APIs; e.g. the type provider v7 serializes with `z.output`, and TipTap 3 bundles Underline/Link in StarterKit |
| Excalidraw embed for diagrams | Rejected (human choice, AI recommendation) in favor of Mermaid | ~1–2 MB bundle and higher risk vs diagrams-as-code engineers already use |
| TipTap JSON as the storage format | Rejected for sanitized HTML | One format for editor, importers, templates and export ([decision 5](./decisions.md#5-store-content-as-sanitized-html)) |
| Real-time collaboration | Deferred | Too large for the first version; optimistic versioning prevents data loss instead |
| First version of "reload after conflict" | Simplified by the AI on self-review (a nested `fetchQuery` wrapping `refetch`) | Needless indirection |
| Sanitizer draft with an `exclusiveFilter` and a misleading comment | Removed | Did nothing; comment described behavior the code didn't have |
| Unit test expecting `titleFromFileName('.md')` to fall back | Test failed: Node treats `.md` as a dotfile with no extension. Replaced with a realistic case | Such a file is already rejected (415) earlier; the test was asserting an impossible path |
| Header layout | Browser screenshot at 390 px showed the title input squeezed to 0 px. Fixed with a compact header (logo-only, icon sign-out) | Found by verification, not by reading code |
| Neon as the production database (AI plan) | Replaced by a Render Postgres declared in `render.yaml` when the human hit a Vercel-only sign-up flow at deploy time | Fewer accounts and zero manual wiring outweigh the 30-day expiry of the free database |
| Rendering diagrams in a dialog opened from inside the editor | Dialog moved to a React portal on `<body>` before it shipped | Inputs inside ProseMirror's DOM can be captured by the editor; a portal keeps the textarea independent |
| Canvas spike before coding | Read Excalidraw 0.18's `.d.ts` and built CSS first: confirmed `onScrollChange`/`updateScene`/`exportToSvg`, that its root creates no stacking context (so the page can sit at z-index 3 between canvas and toolbars), and that keyboard/paste handlers ignore focus outside its container | Avoided building on guessed APIs and an input-capture bug |
| Excalidraw install | The app went blank: npm installed React 18 for an Excalidraw sub-dependency next to the app's React 19. Diagnosed from the error ("reading 'useEffect' of null") and `npm explain`; an npm `overrides` attempt failed, the fix was pinning React 19 at the workspace root (single copy) plus Vite `dedupe`, verified with a clean `npm ci` | Found by the browser check, not by type-checking or unit tests |
| Page-only PDF without browser header/footer | Spiked before building: rendered a 70-paragraph A4 page through headless Chrome's print pipeline to confirm `@page { margin: 0 }` + `box-decoration-break: clone` keeps margins on every page | The rest of the page-guide design depended on it |
| Text cursor near the bottom of the page | Browser test showed the whole workspace (Excalidraw toolbar, page, controls) shifted up: `overflow: hidden` containers are still programmatically scrollable. Fixed with `overflow: clip` and canvas panning that follows the caret | Visible only in a real browser with a page taller than the viewport |
| Dropping a drawing on a paragraph | First version used the exact drop position and split "Second paragraph" in two in the exported PDF. Changed to insert between top-level blocks | Found by reading the generated PDF, not the DOM assertions |
| Verification script false alarms | Two failures came from the test script itself (keys sent to the `<select>` before focus returned to the editor; reading the canvas before the 1 s debounce fired; a regex not expecting `&quot;`). Each was isolated with a minimal reproduction before concluding it was not a product bug | Avoids "fixing" correct code |
| Bug report: "adding a library from the Excalidraw library site does nothing" | Root cause found by reading Excalidraw 0.18's source before changing code: the return URL carries `#addLibrary=<url>`, which only the `useHandleLibrary` hook processes, and the embed never called it (and had no library storage). Fixed with the hook + a tested `localStorage` adapter; the canvas also opens in drawing mode on return, because view mode hides the library sidebar. Verified in headless Chrome by replaying the return URL with a real catalog library: confirm prompt, 2 items installed, still there after reload | The second problem (hidden sidebar) would have made a correct fix look broken |
| Product-owner feedback on the library fix: the page controls covered "Browse libraries", and every added library opened another tab of the document | Reading Excalidraw's `LibraryMenuBrowseButton` showed the site receives `target=${window.name \|\| "_blank"}`: an unnamed tab always gets a new one. A unique `window.name` per tab makes the site navigate the original tab's hash, so the library installs live (and the matching token skips the prompt). Controls now shift by the measured sidebar width. Verified in headless Chrome clicking the real "Add to Excalidraw" button: still 2 tabs, original tab not reloaded, 0 prompts, 7 items in the sidebar | The tab behavior looked like an inherent limit of the library site; the source showed it was a one-line configuration on our side |
| Team workspaces with ~70 minutes left | Scoped before coding: the AI read the access rule, schema and list page, proposed an MVP and asked the three product questions that change the schema and permissions (edit vs view, who adds members, moving existing documents). Built API first with TDD (access rule unit tests, 12 HTTP + SQL integration tests), then UI, then verified in headless Chrome as three users (Alice creates a team and adds Bob, Bob edits the team document, Carol never sees the team). One reported failure was the script reading the list before it refreshed, confirmed by the screenshot | Asking the product questions up front avoided rework on the riskiest part (permissions) under time pressure |
| Product-owner feedback: the browser's native "Delete …?" popup looked out of place | Replaced with an in-app `ConfirmDialog` on the existing native `<dialog>`, with a component test. The headless-Chrome check then caught two pre-existing issues the popup had hidden: every dialog shared the id `dialog-title` (wrong accessible name when several dialogs are mounted) and `showModal` put the initial focus on the close button, ignoring React's `autoFocus`. Fixed with `useId` and a `data-autofocus` hook in `Dialog` | Verified by script: Esc keeps the document, Delete removes it, 0 native dialogs, focus on Cancel, desktop and 375 px layouts |
| Choosing a stretch goal for a 20-minute slot | The AI checked the optional list against the code first: PDF export and role-based sharing already existed; version history and comments need schema + UI (too big); presence indicators were borderline. Recommended Markdown export (browser-only, no schema change); the human approved | Picks the item that completes a feature (export) with the least risk |
| Markdown export, first browser check | Round trip (import a `.md`, export it) passed for diagrams but showed that **import** already lost `~~strikethrough~~` and code-block languages; fixed in the sanitizer with tests. The 390 px screenshot showed the new header icon squeezing the title field again (the bug fixed earlier), so PDF and Markdown moved behind one **Export** menu on mobile | Both found only by the end-to-end check, not by the unit tests |
| `npm install -w` crashed inside npm (arborist `reading 'location'`) | Declared the dependency in `package.json` and ran a root `npm install`; confirmed a single React 19 copy afterwards | Known npm workspace bug; avoids touching the lockfile by hand |
| Bug report: "the mouse cursor turns white for a few seconds when a document opens" (no screenshot possible) | Measured instead of guessed: a headless-Chrome probe sampled the computed `cursor` on a grid every 50 ms while opening and creating documents on the live site, and a `longtask` observer measured main-thread blocking. Only `auto`, `default` and Excalidraw's `grab` appeared, with 0 ms of long tasks, so no freeze or broken cursor style was found. The likely explanation is the white open hand Windows shows for `grab` over the canvas (Excalidraw view mode allows panning by dragging); reported to the product owner instead of changing the cursor blindly | A UI symptom that cannot be shown can still be turned into measurements |
| Dark mode | Done as a token swap because components already used tokens only. Contrast computed for every text/background pair before writing CSS. The headless check caught the mobile editor title squeezed again by the new header button (toggle now hidden there on small screens); the anti-flash script was verified with the app's JavaScript blocked | Same class of header bug as before, caught by the same 390 px screenshot |
| Initial bundle of 732 kB (230 kB gzip) | Editor route lazy-loaded → 316 kB (100 kB gzip) initial | Login and list don't need ProseMirror |

## How correctness, UX and reliability were verified

- **Automated:** `npm test`: access rules, sanitizer, importers, full sharing flow over HTTP + SQL, import endpoint limits, autosave behavior. See [testing](./testing.md).
- **Database parity:** the same integration suite passed on PGlite and on Postgres 17 (Docker), covering both production and local drivers.
- **Types and build:** strict TypeScript (`noUncheckedIndexedAccess`) and production builds of both apps on every step.
- **Real browser:** a scripted Chrome walkthrough as two users (owner shares → recipient sees it under "Shared with me", read-only), reload to confirm formatting persists, mobile viewport check, and no unexpected console errors.
- **Production:** after each deploy, scripted browser checks ran against the live URL (two users, share as viewer, reload, read-only; create from template, insert and save a diagram), deleting their own test documents afterwards.
- **Swagger:** checked that every route appears at `/api/docs` with request and error schemas.

## Assumptions

- "Sharing" means access between named accounts, not public links.
- "File upload" means importing a file into a new editable document.
- Simultaneous editing must not lose data. The first version refused the second save; edits now merge live.

## Timeline

| When | Milestone |
|---|---|
| First 2 hours | Plan, API, tests, web app, deploy, templates and Mermaid diagrams |
| Same day, from product feedback | Canvas around the page, drawing mode, A4 export, library fixes, team workspaces, Markdown export, dark mode |
| Relaunch, December 2026 | New name, permanent database, realistic demo content, CI, rewritten README, native canvas, live editing |

## Relaunch notes

- **Checked before changing:** the agent probed the live demo, found it was not responding, and compared hosting terms in the providers' own docs before recommending the database move.
- **Lockfile damage caught:** `npm install` removed 411 lines from the lockfile, including Linux-only packages. The change was discarded, only names were edited, and `npm ci` confirmed the result.
- **A suspected editor bug that was not one:** while recording the demo, typed text landed at the top of the document. Bisecting the recording script showed it only happened when a key was sent in the same instant as the click; a 40 ms gap was enough, even with the CPU slowed six times.

## Native canvas notes

- **Split by risk:** the plan gave the data contract, the canvas and the moves between canvas and document to the stronger model, because a mistake there loses a user's drawing. A cheaper model did the closed tasks: converting old scenes, removing Excalidraw and updating the docs. The first model reviewed that work, and tested the result in a browser.
- **The hard part was not drawing:** it was one undo and one save spanning two systems that store things separately. The rules were written as plain functions first and checked with random sequences of moves, undos and redos.
- **Failures were provoked, not assumed:** the browser run blocked each of the two save requests during a move, to see that the drawing survived.
- **A license checked at the source:** the font file only says "All rights reserved". The publisher's page states the open license, so the font ships with that license text and a credit.
- **The final review found what the tests had not:** a separate review pass over the whole branch reported 14 problems, several able to lose a drawing: a second person's outdated tab overwriting the canvas, undo after resizing the window, a text box closed by going back, and the text tool broken under `npm run dev`. All were fixed, most with a test first, and the main ones were checked again in a browser.

## Live editing notes

- **A question answered before code:** the product owner asked about Kafka. The agent explained that a broker carries messages but does not merge edits, and that one server has nobody to send them to. The reasoning is in [decision 25](./decisions.md#25-live-editing-with-yjs-on-the-same-server).
- **More code removed than expected:** two save loops, version checks and the ordering between them, all built for the previous model, were replaced by one shared document.
- **Random sequences paid off again:** undo is the library's job, and it looked right by hand. Random sequences by two people showed shapes disappearing: Yjs skips the parts of an undo that someone else changed. The first fix covered only the reported case and failed on others, so it was replaced by a general rule, then checked with 7,000 sequences.
- **A first explanation that was wrong:** in a browser run a line vanished while two people typed. The agent blamed one key in the script, and the next run passed. Later it failed again, so the sequence was repeated 160 times: it also happened with one person alone, and only when two keys were sent in the same instant (10 of 80, against 0 of 80 with 50 ms between them). It is the same effect found while recording the demo, not live editing.
- **Reading the code found what the runs had not:** dragging a drawing out of the page used its content from the start of the drag, so a shape someone else added meanwhile was lost. It now has a test.
- **The live site showed what no local run could:** after someone's access was removed, their page stayed open for 20 s, because the hosting proxy delays the closing of a connection. A test with a modified browser then showed that it could still write during that time. Access now ends inside the server at once, without depending on the connection.

## Drawing guides, figure library and sheets notes

- **The request was a nicer line; the answer was real pages.** A thicker line would still have crossed the text. The first answer to page breaks (decision 15) had ruled out separate sheets as too much work; decorations made them possible without a second editor.
- **Screen and paper were compared, not looked at:** a script wrote random documents (headings, nested lists, quotes, code, drawings), exported each to PDF and compared the text of every page. The hand-made document had passed; the random ones showed that a heading at the start of a quote moved the page by 31 px on paper and not on screen. After the fix, 24 documents with 174 pages were identical.
- **Part of the first failures were the script's own:** two copies of it were writing the same PDF file. They were separated and run again before any of the app's code was changed.

## Visual identity notes

- **Shown before published:** the product owner asked for a site with personality, without excess. The agent proposed a direction in words, built only the landing page and the sign-in on a branch, and the look was approved there before anything else changed.
- **Playing with it found what reading had not:** a script used the landing page like a visitor. Pulling one shape out of the page dragged its arrows along, stretched across the screen. Arrows now stay on their side, with a test.
- **The live site was tested as a visitor again:** there, the page takes longer to start, and the script dragged the sketch while it was still drawing itself. Only one shape moved. The whole sketch now moves from the first moment.
- **The checks only followed the expected path:** they dragged the whole sketch, and the product owner dragged the shapes one by one. Words were cut, arrows were left behind and each drop moved the others. Six ways of moving the sketch now stay correct.
- **Measured, then limited:** thumbnails with diagrams made phones download 690 kB for pictures the size of a stamp. Phones now show the text of the diagram.
- **A new page exposed an old bug:** next to a large headline, a tiny diagram was impossible to miss. Every Mermaid diagram in the app had been limited to 300 pixels, the browser's default size for an SVG.
