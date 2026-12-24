# Decision log

Each entry: decision, alternatives considered, tradeoff, reason.

### 1. Target tech teams; core first, differentiators second
- **Decision:** Position the product for product/engineering teams. Build the full core (editing, import, sharing, persistence, deploy) before any differentiator. Differentiators: document templates, then Mermaid diagrams.
- **Alternatives:** Generic editor; or lead with differentiators.
- **Tradeoff:** Fewer "wow" features early; a narrower audience.
- **Reason:** A complete core is worth more than several half-finished extras. A specific audience makes feature choices easy to justify (templates for specs/RFCs/postmortems; diagrams-as-code that engineers already use).

### 2. TypeScript end to end, npm workspaces monorepo, single deployable
- **Alternatives:** Next.js full stack; separate frontend and backend deployments.
- **Tradeoff:** The API also has to serve static files.
- **Reason:** One URL, no CORS, same-origin httpOnly cookies, one deploy to keep alive on a free tier. A standalone Fastify API keeps the API contract explicit and documentable with Swagger, which Next.js route handlers make clumsier.

### 3. Fastify + Zod type provider
- **Alternatives:** Express + hand-written OpenAPI; NestJS.
- **Tradeoff:** Less widely known than Express.
- **Reason:** One Zod schema per route gives request validation, TypeScript types and the OpenAPI document, so Swagger cannot drift from behavior. NestJS is heavier than this scope needs.

### 4. Postgres everywhere: managed Postgres in production, embedded PGlite locally and in tests
- **Alternatives:** SQLite (simple, but file storage is wiped on Render's free tier); Postgres in Docker for local development; mocked repositories in tests.
- **Tradeoff:** Two drivers (postgres-js and PGlite) behind one Drizzle interface.
- **Reason:** Anyone can run the project with zero setup; tests exercise real SQL (constraints, cascades, `ON CONFLICT`) instead of mocks; production gets a durable managed database at no cost. Driver parity is checked by running the integration suite against Postgres 17 too ([testing](./testing.md#against-a-real-postgres)).

### 5. Store content as sanitized HTML
- **Alternatives:** TipTap/ProseMirror JSON; Markdown.
- **Tradeoff:** HTML is less structured than JSON for programmatic edits.
- **Reason:** One format shared by the editor (`getHTML`/`setContent`), importers (marked and mammoth output HTML), templates and future export. Formatting round-trips exactly. Because shared documents render in other people's browsers, the server sanitizes with an allowlist that mirrors the editor's features (stored-XSS protection). Markdown would lose underline.

### 6. Seeded accounts + real login; no sign-up
- **Alternatives:** A "switch user" dropdown with no auth; full sign-up and password reset.
- **Tradeoff:** Visitors can only use three accounts.
- **Reason:** A real session (bcrypt + JWT in an httpOnly cookie) makes the access rules meaningful and testable. The login page offers one-click sign-in per demo user, so it costs visitors nothing. Sign-up adds flows (validation, email uniqueness UX, reset) that don't demonstrate anything new.

### 7. Sharing by email with viewer/editor roles; 404 for no access
- **Alternatives:** Single "has access" flag; share links; 403 for unauthorized reads.
- **Tradeoff:** Roles add a little UI and enforcement code.
- **Reason:** Read-only sharing is the first thing corporate teams ask for (status updates to management, specs to clients). Ownership stays a column (exactly one owner); shares are rows. Returning 404 instead of 403 for documents you can't see avoids confirming that a private document exists.

### 8. Autosave with optimistic concurrency; no real-time collaboration
- **Status:** superseded by [decision 25](#25-live-editing-with-yjs-on-the-same-server).
- **Alternatives:** Manual save button; last-write-wins; Yjs/CRDT with WebSockets.
- **Tradeoff:** Simultaneous editors don't merge; the second one is asked to reload.
- **Reason:** Real-time co-editing is a project of its own (CRDT, presence, a WebSocket server, persistence of updates) and would have put the core at risk in the one-day first version. A `version` column plus `UPDATE … WHERE version = ?` makes silent overwrites impossible, which is what really matters for data safety.

### 9. File upload = import as a new document (.txt, .md, .docx, ≤ 5 MB)
- **Alternatives:** Attachments stored per document; import into an existing draft.
- **Tradeoff:** Images and table layout from .docx are dropped.
- **Reason:** Teams already have drafts in Word/Markdown; turning them into editable, shareable documents is the most useful product behavior, and it reuses the same content pipeline (convert → sanitize → store). Attachments would need object storage, which free hosting lacks.

### 10. Render free web service + Render free Postgres, both in one blueprint
- **Status:** the database half was replaced by [decision 22](#22-neon-for-the-production-database).
- **Alternatives:** Vercel (serverless functions + separate DB); Fly.io/Railway (no longer free); Neon as an external database (first choice in the plan, but its sign-up now routes through a Vercel integration, which adds another account and manual wiring).
- **Tradeoff:** Cold start of ~50 s after idling; the free database expires 30 days after creation.
- **Reason:** Zero cost, one account, and one click: `render.yaml` creates the database and the service and wires `DATABASE_URL` itself, so the deploy is fully reproducible from the repo. 30 days covered the first version, and the app accepts any Postgres through `DATABASE_URL`.

### 11. Small UI choices
- Native `<dialog>` for modals: focus trapping and Esc come from the browser, no library needed.
- Editor route lazy-loaded: the login page and list load ≈ 100 kB gzip instead of ≈ 230 kB.
- Latest stable libraries at the time of writing (TypeScript 7, Zod 4, React 19, Vite 8, TipTap 3). APIs were checked against the installed packages' own docs and types before use.

### 12. Templates live in code, not in the database
- **Alternatives:** A `templates` table with an admin UI; user-defined templates.
- **Tradeoff:** Adding a template needs a deploy.
- **Reason:** Five curated templates cover the recurring tech-team documents (spec, RFC, client announcement, management update, postmortem). In code they are reviewed like any change and a unit test guarantees each one renders exactly in the editor. User-defined templates ("save as template") are a natural next step.

### 13. Diagrams as Mermaid source, not drawings
- **Alternatives:** Embedding Excalidraw (freehand whiteboard); storing rendered SVG/PNG.
- **Tradeoff:** No freehand drawing; users write a small text syntax (mitigated by starter examples and live preview).
- **Reason:** Engineers already write Mermaid (GitHub renders it), the source is plain text that survives sanitization and diffs, and the library is loaded on demand. Excalidraw would add ~1–2 MB and a canvas-based data model. Storing only the source means diagrams always re-render with current styles; ` ```mermaid ` fences in imported Markdown become diagrams for free.

### 14. Canvas around the page with Excalidraw
- **Status:** superseded by [decision 24](#24-native-canvas-instead-of-excalidraw).
- **Context:** after shipping, the Mermaid dialog proved impractical for quick sketches; the product owner asked for an Excalidraw-like canvas using the dotted background, with drag/click to include drawings, a movable page (lock/reset) and page-only printing.
- **Decision:** embed `@excalidraw/excalidraw` as the background and render the page as a DOM overlay positioned with the canvas' scroll/zoom. Reverses the earlier "no Excalidraw" call (decision 13): the cost (≈ 347 kB gzip) is now justified by an explicit product need and is paid only when the canvas opens.
- **Alternatives:** a hand-built SVG drawing tool (hours of work for a worse result); rendering the page inside Excalidraw as an embeddable/iframe (the rich-text editor would lose focus handling and selection).
- **Tradeoffs:** the canvas is **last-write-wins** (no merge between simultaneous editors); included drawings are **static images** (edit on the canvas and include again); below 768 px the classic layout is used.
- **Storage:** the scene is a `jsonb` column on `documents`, saved through its own endpoint and excluded from document queries. Included drawings are SVG `data:` URIs inside the HTML, so sharing, printing and export need no extra storage or access rules; the sanitizer only accepts `data:image/*` sources.
- **Page lock** is a per-browser preference, not document data, so one person locking the page never blocks a collaborator.

### 15. A4 pages with guides instead of true pagination
- **Status:** the guides were replaced by separate sheets in [decision 26](#26-separate-a4-sheets-in-the-editor). The page format and the way to print are still these.
- **Context:** the product owner could not tell where the PDF would break pages on an infinite page, and the browser added its own header/footer to the PDF.
- **Decision:** make the on-screen sheet exactly the printed page (A4, 25 mm margins, same fonts) and draw page-break guides at every 247 mm of content; print with `@page { margin: 0 }` (no browser header/footer) and cloned padding on each page.
- **Alternatives:** true paginated editing (separate page boxes, content reflow — Google Docs-level layout engine); generating PDFs with a library (pdfmake/jsPDF) or server-side headless Chrome.
- **Tradeoff:** guides are exact for text but can drift when an image is pushed to the next page; page size is fixed to A4 (product owner's choice).
- **Reason:** the browser is the same layout engine for editing and printing, so what is on screen is what is exported, at no extra cost. A PDF library would lay out text differently than the editor, and server-side Chrome does not fit a free 512 MB instance.

### 16. Drawing mode and include/remove semantics
- **Status:** superseded by [decision 24](#24-native-canvas-instead-of-excalidraw).
- **Decision:** a separate drawing mode (product owner's choice over auto-showing tools on canvas click); included drawings are linked to their canvas elements by an id in Excalidraw's `customData` and `data-drawing-id` on the image.
- **Tradeoff:** copies of tagged elements (copy/paste on the canvas) carry the same id and are treated as the same drawing.
- **Reason:** a calm canvas while writing, and a single button that both includes and removes without a separate table of drawing records.

### 17. Shape library kept in the browser
- **Status:** superseded by [decision 24](#24-native-canvas-instead-of-excalidraw).
- **Context:** installing a library from libraries.excalidraw.com returned to the app but added nothing: the embed did not handle the `#addLibrary` return URL and had no library storage.
- **Decision:** use Excalidraw's `useHandleLibrary` with a `localStorage` persistence adapter; name each tab (`window.name`) so the library site returns to the same tab and the library installs live; open the canvas in drawing mode when a page load carries a library to install.
- **Alternatives:** store the library per user in the API (new table and endpoints); per document in the canvas scene (a library would have to be reinstalled in every document).
- **Tradeoff:** the library does not follow the user to another browser or device.
- **Reason:** the library is a personal toolbox, like the page lock, not document data; browser storage fixes the bug with no API or schema change. Moving it to the API later only means swapping the adapter.

### 18. Team workspaces: membership grants edit access
- **Context:** product-owner request: one employee works on several projects with different people; the list should be scoped by team.
- **Decision:** `teams` + `team_members` tables and a nullable `documents.team_id`. A document belongs to at most one team; **every member can edit** it, the creator stays its owner (delete, sharing). Any member can add colleagues by email. Documents enter a team when created there (new, template, import). Choices made by the product owner from three options presented.
- **Alternatives:** view-only membership with per-document sharing for edits (less useful day to day); admin role per team (more rules and screens); moving existing documents between teams (more UI and edge cases).
- **Tradeoffs:** no member removal or roles yet; a removed user would need a database change. Team access is resolved in the same single query as owner and shares, so it adds one `LEFT JOIN`, not an extra round trip. Non-members get 404, like private documents.
- **Reason:** the smallest model that makes teams useful, built on the existing access rule (one more input to `resolveAccess`) instead of copying shares to every member, which would go stale as members join.

### 19. Markdown export in the browser with Turndown
- **Context:** optional stretch goal ("Export to PDF or Markdown"); PDF already existed.
- **Decision:** convert the editor's current HTML to GitHub-flavored Markdown in the browser with Turndown (pinned to 7.2.4, a release older than two weeks) plus four rules: Mermaid blocks become ` ```mermaid ` fences (the importer's format, so exports round-trip), `<s>` becomes `~~`, underline stays as inline `<u>` (Markdown has none), and tight lists with one space after the marker. The file is named after the document title.
- **Alternatives:** a server endpoint (an extra route and round trip for data the browser already has, and it would miss unsaved edits); a hand-written ProseMirror serializer (more code to own for the same output); TipTap's Markdown extension (also changes how the editor parses content).
- **Tradeoffs:** included drawings and .docx pictures stay as `data:image` URIs: nothing is lost and editors such as VS Code render them, but GitHub does not. Fonts are dropped (no Markdown equivalent). The document title is the file name, not an added H1, because templates already start with their own heading.
- **Found while verifying:** the round trip (import a `.md`, export it) showed that importing already lost `~~strikethrough~~` and code-block languages. The sanitizer now maps `<del>`/`<strike>` to `<s>` and keeps only `language-*` classes on `<code>`.

### 20. Dark mode by token swap, light figures and light print
- **Status:** drawings now follow the theme ([decision 24](#24-native-canvas-instead-of-excalidraw)). Diagrams and pictures of older drawings keep the white background.
- **Context:** product-owner request.
- **Decision:** a second set of values for the existing color tokens under `:root[data-theme="dark"]`, limited to `@media screen`; system setting by default, header toggle remembered in `localStorage`, applied by an inline script before the first paint. Diagrams and included drawings keep a white background.
- **Alternatives:** Tailwind `dark:` variants on every component (hundreds of class changes, easy to miss one); rendering Mermaid with its dark theme (re-render on every toggle, and the PDF would then need a light re-render); a three-way light/dark/system control (more UI for little gain: clearing the choice is rarely needed).
- **Tradeoffs:** figures are bright rectangles on the dark page; the user cannot go back to "follow the system" without clearing site data.
- **Reason:** components already used tokens only, so the change is one CSS block, a small hook and a button, and it cannot leak into printed output.

### 21. Accepted dependency advisories
`npm audit` reports 4 moderate advisories, all from the esbuild bundled with `drizzle-kit` (dev server issue). It is a command-line tool for generating migrations and is not part of the running app. Accepted.
`npm audit --omit=dev`, which covers what is shipped, reports none. Removing the previous canvas library ([decision 24](#24-native-canvas-instead-of-excalidraw)) took the total from 20, one of them critical, to 7; patch updates fixed three more.

### 22. Neon for the production database
- **Context:** the live demo stopped responding once the project became a long-lived portfolio piece. The likely cause is decision 10: Render's free Postgres expires after 30 days.
- **Decision:** keep the app on Render and move only the database to Neon's free plan, which has no expiry date. `DATABASE_URL` is set in the Render dashboard and never committed.
- **Alternatives:** a paid Render database (a monthly cost for a demo); moving the API to Neon Functions as well (split deployment, cross-origin login, a newer product); Supabase.
- **Tradeoffs:** a second account and one manual step on deploy. Neon suspends an idle database, so the first query after a pause is slower.
- **Details:** the driver closes unused connections after 60 seconds, before Neon suspends the database and drops them. The connection is direct rather than pooled, because there is one instance with at most five connections.

### 23. Daily reset of the public demo
- **Context:** anyone can sign in with the demo accounts, so one visitor could delete the examples or leave something offensive for the next.
- **Decision:** with `DEMO_RESET_HOURS` set, the API deletes the demo accounts and seeds them again once the interval has passed. It checks at startup, which is when a sleeping free instance wakes up, and hourly while awake. The sign-in page tells visitors.
- **Alternatives:** a scheduled job (another service to run, and it would wake the app for nobody); a private copy of the data per visitor (best isolation, but it breaks the demo of sharing between two browsers); read-only accounts (nothing left to try).
- **Tradeoffs:** a document open during a reset stops saving. Vandalism can stay visible for up to a day.
- **Details:** accounts keep their ids, so sessions survive. Their creation date marks the last reset, so no table is needed. A row lock keeps two instances from resetting at once. It is off by default because it deletes data.

### 24. Native canvas instead of Excalidraw
- **Context:** a drawing included in the document was a frozen picture with a white background (a white box in dark mode): not editable in place, and stale after edits on the canvas. Page and drawings were two systems synchronized on every scroll, the library's toolbar floated over the page, and the library was heavy.
- **Decision:** write Dofa's own drawing engine. One SVG renderer serves the canvas, the document and the exports. Page and drawings are children of one DOM layer, moved by one CSS transform written directly to the DOM, so scrolling renders nothing in React. Hand-drawn strokes come from [roughjs](https://roughjs.com) and [perfect-freehand](https://github.com/steveruizok/perfect-freehand) (both MIT); the drawing font is Excalifont (OFL-1.1, self-hosted).
- **Alternatives:** keeping Excalidraw and patching it (its canvases cannot be layered with the page, and an export stays a picture); [tldraw](https://tldraw.dev/sdk-features/license-key) (production needs a license key: a commercial one, or a hobby one that keeps a watermark); an HTML canvas renderer (SVG gives a DOM node per element, CSS theme variables, crisp print and the same markup for export).
- **Drawings move, they are never copied:** each element lives either on the canvas or in the document. In the document a drawing is a TipTap block that keeps its shapes as JSON and is edited in place; dragging it out returns it to the canvas.
- **Undo, saving and concurrent edits:** the first version kept two histories and two saves, ordered so a drawing was never missing from both, and refused outdated saves. [Decision 25](#25-live-editing-with-yjs-on-the-same-server) replaced all of it with one shared document.
- **Compatibility:** scenes saved in the old format are converted when opened and stored in the new one on the first edit. Pictures of drawings included earlier stay pictures.
- **Tradeoffs:** the drawing engine is now ours to maintain. SVG would be slower than a canvas with thousands of elements. Lost on purpose: installing shape libraries (Dofa has [its own figures](#27-library-figures-are-shapes-not-groups) since), pasting new images onto the canvas, rotation (kept and shown on old elements, not editable), grouping and the library's Mermaid conversion. Phones show drawings read-only.
- **Measured** (production build, gzip): the canvas costs about 34 kB instead of 371 kB, and opening a document downloads 286 kB of JS/CSS instead of 620 kB (plus a 25 kB font when there is drawn text).

### 25. Live editing with Yjs, on the same server
- **Context:** the product owner asked to see other people editing in real time. Until then the second person to save was asked to reload.
- **Decision:** each document is one [Yjs](https://yjs.dev) document holding text, title and canvas. [Hocuspocus](https://tiptap.dev/docs/hocuspocus) (MIT) serves it over a WebSocket inside the existing Fastify process. Yjs is a CRDT: changes made at the same time, or offline, merge to the same result in every browser.
- **Alternatives:** a hosted service such as Liveblocks or Tiptap Cloud (another account, documents leave our database, and the interesting part would not be ours); operational transformation (needs a server that orders every change, and more code); refreshing every few seconds (no cursors, and conflicts remain); text only, with the canvas still asking to reload (half a feature, and moves between the two would remain two saves).
- **No message broker (Kafka, Redis):** a broker carries messages between servers; it does not merge edits, which is the hard part here. With one server there is nobody to carry messages to. With several, people in the same document could be connected to different ones, and Redis publish/subscribe between them is the natural step (Hocuspocus has an extension for it). Kafka would fit a stream of events consumed by other systems, such as analytics or audit, not keystrokes that matter for milliseconds.
- **Storage:** the Yjs state is the source of truth, stored with HTML and canvas copies ([database](./database/database.md#live-state-and-readable-copies)). Storing every single update would lose nothing in a crash, but would keep the free database busy all the time.
- **Security:** live changes reach other browsers directly, so the server checks each one before passing it on ([backend](./backend.md#live-editing)).
- **Tradeoffs:** 56 kB more to download. "Saved" means the server has the change; a crash can lose up to 10 s of it, unless someone still has the document open, whose browser sends it again. The Yjs history grows with editing, even when text is deleted. For the same shape, or the same drawing in the page, the last change wins.
- **Removed:** the save endpoints for text and canvas, version checks, save ordering between the two, and the "reload" banners.

### 26. Separate A4 sheets in the editor
- **Context:** page breaks were a thin dashed line across the text, easy to miss, and text ran straight through it.
- **Decision:** show the document as separate sheets. The text is still one flow in one editor: whatever starts a page is pushed down to it with a ProseMirror decoration, a margin before a block or a spacer inside a long paragraph. Breaks are measured in the browser after each change and are never part of the document, so they do not reach other people, the history or the stored HTML. In print the same decorations become forced page breaks.
- **Rules:** text, lists and quotes split between lines; drawings, diagrams, pictures and code blocks move whole, unless they are taller than a page; a heading never stays alone at the end of a page.
- **Alternatives:** a more visible line (text would still cross it); one editor per page (selection, undo and live editing would have to work across editors); TipTap's paid pagination extension.
- **Tradeoffs:** each change lays the document out twice, once without breaks to measure it. In a 48-page document, typing on the first page stays at 60 frames per second. Something taller than a page crosses the space between sheets. Drawings on the canvas next to the second page onwards are now beside a different part of the text, because pages take more room.

### 27. Library figures are shapes, not groups
- **Context:** the product owner asked for a library like Excalidraw's, with simple figures for software diagrams.
- **Decision:** 16 figures (database, queue, service, person, cloud…) that are shape types like the rectangle: one element with a label, colors, resizing and attached arrows. Each one is a function from width and height to SVG paths ([`figures.ts`](../apps/web/src/drawing/model/figures.ts)).
- **Alternatives:** figures made of several shapes, as in Excalidraw (they need grouping, or fall apart when dragged); vendor icons such as AWS's (trademark rules, and pictures that ignore the theme and the hand-drawn style); importing `.excalidrawlib` files (needs grouping first).
- **Tradeoffs:** adding a figure is a code change, and people cannot save their own. The API lists the accepted types, so both apps change together; a shared example file is tested by both.

### 28. A landing page made of the product
- **Context:** the demo opened on a password form. Visitors of a portfolio project decide in seconds, and nothing on that screen showed what Dofa does.
- **Decision:** `/` is a landing page whose first screen is a working drawing board next to a document. Drawings are dragged in with the app's own engine, without an account. Below it, three small working pieces. The look comes from technical drawing: blueprint paper, white hand-drawn lines.
- **Alternatives:** a video or screenshots (lighter, but nothing to try, and out of date after each change); opening the real editor as a guest (needs anonymous documents on the server, and cleaning them up); the usual page of feature cards.
- **Tradeoffs:** the landing page downloads the drawing engine (151 kB in total). The board needs a mouse and a wide screen; phones see a still page. The strong color stops at the sign-in, because inside the app the documents matter more than the brand.
- **Motion:** only the sketch draws itself, once, and not when the system asks for reduced motion. Everything else moves in answer to the visitor.

### 29. Thumbnails drawn in the browser
- **Context:** the documents page was a list of titles, and documents that hold drawings look different from each other.
- **Decision:** a light route returns the start of a document and the drawings near its first page; the browser draws them small, with the same renderer as the editor. Cards ask for it only when they get close to the screen, and again only when the document changes.
- **Alternatives:** pictures generated on the server (a headless browser does not fit in the free plan's memory, and every edit makes them old); pictures uploaded by whoever edits (viewers of imported documents would have none, and the server cannot check that a picture matches the text); sending the content with the list (heavy for people with many documents).
- **Tradeoffs:** one request per visible card. Pictures over 20 kB are left out. A canvas in the old format appears without drawings until someone opens it. On large screens, a list with diagrams loads the diagram library in the background, which opening one of them would need anyway.

### 30. Drawing tools beside the page
- **Context:** one toolbar held more than 20 controls for two different things, text and drawings. Undo was in two places, and exports sat among the page controls.
- **Decision:** drawing tools go to a palette on the canvas, where they are used. The top toolbar has the text formatting, or the style of what is selected. Export moved to the header, and view controls became one panel.
- **Alternatives:** keeping one toolbar and hiding tools in menus (one more click for the most used ones); a toolbar that appears over the selected text (covers the text being read).
- **Tradeoffs:** the pointer travels further between text and drawing tools; the keyboard shortcuts avoid it. Below 1024 px the palette would cover the page, so the tools stay in the toolbar.
