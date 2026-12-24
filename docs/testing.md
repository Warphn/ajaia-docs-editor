# Testing

```bash
npm test            # all suites (API + web), from the repository root
npm run typecheck   # strict TypeScript for both apps
```

654 tests (170 API, 484 web). No database or browser setup is needed: API integration tests run against an in-memory Postgres (PGlite).

## Strategy

Test where the risk is: access control, data integrity and simultaneous edits. UI rendering is verified manually (see below) because it changes fastest and breaks least silently.

| Layer | File | What it proves |
|---|---|---|
| Unit | [`access-control.test.ts`](../apps/api/src/lib/access-control.test.ts) | Owner/editor/viewer/no-access resolution, team members get edit access (stronger than a view-only share), each permission check |
| Unit | [`sanitize-html.test.ts`](../apps/api/src/lib/sanitize-html.test.ts) | Supported formatting survives; `<del>` becomes `<s>`; only `language-*` classes kept on `<code>`; scripts, event handlers and `javascript:` links are removed; embedded `data:image/*` images kept, remote/HTML/script image sources removed; only font-family styles kept; valid drawing blocks kept whole, invalid ones refused, drawing data removed from other blocks |
| Unit | [`file-to-html.test.ts`](../apps/api/src/modules/imports/file-to-html.test.ts) | .txt/.md/.docx conversion (a real .docx is built in memory), ` ```mermaid ` fences become diagram blocks, 415/400 errors |
| Integration | [`documents-and-sharing.test.ts`](../apps/api/test/documents-and-sharing.test.ts) | Full flow through HTTP + SQL: login, create, open, share, change of role, non-owner cannot share/delete, unrelated user gets 404, revoke, delete |
| Integration | [`import.test.ts`](../apps/api/test/import.test.ts) | Multipart upload creates an owned document; sanitization of imported HTML; 413, 415, 401 |
| Unit | [`template-catalog.test.ts`](../apps/api/src/modules/templates/template-catalog.test.ts) | Every template only uses markup the editor supports (unchanged by the sanitizer), ids are unique |
| Integration | [`templates.test.ts`](../apps/api/test/templates.test.ts) | Listing, creating from a template (title + content), explicit title wins, unknown template → 400 |
| Integration | [`collaboration.test.ts`](../apps/api/test/collaboration.test.ts) | Real WebSocket clients: two people see each other's changes and both are stored; viewers cannot change anything; access is checked on connecting and ends at once when removed, even for a browser that ignores it; another site gets 403; names and colors come from the server; invalid content never reaches the other browser; what another instance stored is merged |
| Unit | [`live-document.test.ts`](../apps/api/src/modules/collaboration/live-document.test.ts) | HTML and canvas become a live document and come back unchanged; the example shared with the web app |
| Unit | [`resolve-duplicates.test.ts`](../apps/api/src/modules/collaboration/resolve-duplicates.test.ts) | A shape found in two places stays in one; drawings with the same id are told apart |
| Unit | [`drawing.schemas.test.ts`](../apps/api/src/modules/canvas/drawing.schemas.test.ts) | A scene converted from the old format by the web app is accepted by the API |
| Integration | [`teams.test.ts`](../apps/api/test/teams.test.ts) | Seeded demo teams, create (name trimmed, empty → 400), add member by email (duplicate → 400, unknown email → 404, non-member → 404), create a document in a team (non-member → 404), members list and edit team documents without a share, non-members get 404 |
| Unit | [`demo-content.test.ts`](../apps/api/src/db/demo-content.test.ts) | Seeded documents survive the sanitizer unchanged; the seeded sketches are valid canvas scenes |
| Integration | [`seed.test.ts`](../apps/api/test/seed.test.ts) | Running the seed twice creates nothing new; Alice gets documents of her own, one with drawings around it, and one she can only read |
| Integration | [`demo-reset.test.ts`](../apps/api/test/demo-reset.test.ts) | Restores vandalized examples after the interval and not before, keeps sessions valid, never touches accounts outside the demo |
| Unit | [`config.test.ts`](../apps/api/src/config.test.ts) | The demo reset is off by default; invalid intervals stop the startup |
| Integration | [`health.test.ts`](../apps/api/test/health.test.ts) | App boots, OpenAPI document is served |
| Unit (web) | [`drawing-transfer.test.ts`](../apps/web/src/editor/drawing/drawing-transfer.test.ts) | Moves between canvas and document with real editors, by one person and by two: undo and redo, deletion, pasted copies; 120 random sequences of moves, edits, undos and redos check that no shape is lost and that both people see the same |
| Unit (web) | [`canvas-store.test.ts`](../apps/web/src/live/canvas-store.test.ts) | One undo step per gesture, layer order restored, changes by two people merged, same order for everyone, arrows follow shapes moved by others |
| Unit (web) | [`live-document.test.ts`](../apps/web/src/live/live-document.test.ts) | The example shared with the API shows complete in the editor; an old canvas converted by two browsers at once; list of people and their colors; idle timer |
| Component (web) | [`DrawingTextEditor.test.tsx`](../apps/web/src/drawing/DrawingTextEditor.test.tsx) | The text box opens under StrictMode, keeps the text when removed or when the browser goes back, limits its length |
| Unit (web) | [`drawing-clipboard.test.ts`](../apps/web/src/drawing/drawing-clipboard.test.ts) | Where copies land on the same surface and on another one |
| Unit (web) | [`geometry.test.ts`](../apps/web/src/drawing/model/geometry.test.ts) | Hit testing per element type and rotation, bounds, area selection |
| Unit (web) | [`transform.test.ts`](../apps/web/src/drawing/model/transform.test.ts) | Resizing (proportions, no flipping, minimum for labels), normalizing a drawing to its origin, text wrapping |
| Unit (web) | [`align.test.ts`](../apps/web/src/drawing/model/align.test.ts) | Snapping to the closest side or middle, only the sides a resize moves, one guide per position, what is left out |
| Unit (web) | [`text-layout.test.ts`](../apps/web/src/drawing/model/text-layout.test.ts) | Labels stay inside each figure; first line on the baseline of its font |
| Unit (web) | [`use-drawing-surface.test.tsx`](../apps/web/src/drawing/use-drawing-surface.test.tsx) | A shape drawn over the page starts selected in its new drawing |
| Component (web) | [`FigureLibrary.test.tsx`](../apps/web/src/drawing/FigureLibrary.test.tsx) | Every figure offered once, picked with a click or handed to the canvas by dragging, closed with Esc |
| Unit (web) | [`page-flow.test.ts`](../apps/web/src/editor/pagination/page-flow.test.ts) | What starts each page: blocks move whole, texts and lists split, headings stay with what follows, content taller than a page |
| Unit (web) | [`move.test.ts`](../apps/web/src/drawing/model/move.test.ts) | Attached lines follow moved shapes; a line dragged alone detaches |
| Unit (web) | [`arrow-binding.test.ts`](../apps/web/src/drawing/model/arrow-binding.test.ts) | Where arrows attach on each shape, and release when the shape is gone |
| Unit (web) | [`constrain.test.ts`](../apps/web/src/drawing/model/constrain.test.ts) | Shift constraints: squares and snapped angles |
| Unit (web) | [`shape-paths.test.ts`](../apps/web/src/drawing/model/shape-paths.test.ts) | Stable hand-drawn paths with finite coordinates, figures inside their box, element creation, changes of font and size, reading the drawing stored in a block (malformed data dropped) |
| Unit (web) | [`export-svg.test.ts`](../apps/web/src/drawing/export-svg.test.ts) | Valid SVG with light colors, typed text escaped, padding |
| Unit (web) | [`convert-legacy-scene.test.ts`](../apps/web/src/drawing/legacy/convert-legacy-scene.test.ts) | Scenes from the previous canvas: every element type, text in shapes, bound arrows, images, malformed data and API limits |
| Unit (web) | [`page-geometry.test.ts`](../apps/web/src/canvas/page-geometry.test.ts) | Canvas/screen coordinates, zoom around the pointer and its limits, page drag and recentering, grid background |
| Unit (web) | [`export-markdown.test.ts`](../apps/web/src/editor/export-markdown.test.ts) | Headings, inline formatting, lists, Mermaid fences, code language, links/quotes/rules/images, drawings as pictures; safe file names |
| Component (web) | [`ExportMenu.test.tsx`](../apps/web/src/components/ExportMenu.test.tsx) | Runs the chosen export and closes; Esc closes without exporting |
| Unit (web) | [`theme.test.ts`](../apps/web/src/theme/theme.test.ts) | A stored choice beats the system setting; no choice follows the system; invalid or unavailable storage falls back; applying a theme sets `data-theme` and `color-scheme` even when it cannot be stored |
| Component (web) | [`ConfirmDialog.test.tsx`](../apps/web/src/components/ConfirmDialog.test.tsx) | Confirm runs the action, Cancel does not, buttons disabled with a pending label while the action runs, failure message shown |
| Unit | [`document-preview.test.ts`](../apps/api/src/modules/documents/document-preview.test.ts) | The start of a document is cut between blocks and loses nothing; heavy parts and far drawings are left out |
| Integration | [`document-preview.test.ts`](../apps/api/test/document-preview.test.ts) | Thumbnails follow the access rule: shared person 200, others 404, no session 401 |
| Unit (web) | [`hero-board.test.ts`](../apps/web/src/landing/hero-board.test.ts), [`shared-caret.test.ts`](../apps/web/src/landing/shared-caret.test.ts), [`sheet-flow.test.ts`](../apps/web/src/landing/sheet-flow.test.ts) | Landing page: what is on the page and the room it takes, arrows find their shapes again, labels are never broken, the other person's cursor, lines per sheet |
| Unit (web) | [`preview-frame.test.ts`](../apps/web/src/documents/preview-frame.test.ts), [`matches-title.test.ts`](../apps/web/src/documents/matches-title.test.ts) | What a thumbnail shows; search by words, without accents |
| Component (web) | [`PreviewContent.test.tsx`](../apps/web/src/documents/PreviewContent.test.tsx) | Stored HTML becomes elements; unknown tags, scripts and remote images are dropped |
| Component (web) | [`DocumentsPage.test.tsx`](../apps/web/src/pages/DocumentsPage.test.tsx), [`LoginPage.test.tsx`](../apps/web/src/pages/LoginPage.test.tsx), [`AccountMenu.test.tsx`](../apps/web/src/components/AccountMenu.test.tsx) | Places, search, template into a team, delete asks first; one-click sign-in and return to the requested page; theme and sign out |

Integration tests use the real app built by `buildApp`, through Fastify's `inject`. The live editing ones open a local port, because they connect with the same client the browser uses.

## Against a real Postgres

The production driver (postgres-js) differs from PGlite, so the same integration suite can target a server:

```bash
docker run -d --rm --name dofa-pg -e POSTGRES_PASSWORD=test -e POSTGRES_DB=dofa -p 55432:5432 postgres:17-alpine
TEST_DATABASE_URL=postgres://postgres:test@localhost:55432/dofa npm test -w apps/api -- --no-file-parallelism
```

[CI](../.github/workflows/ci.yml) runs this on every push to `main` and every pull request, next to type checks, all tests and the build.

## Manual verification

A headless-Chrome walkthrough (Playwright driving the built app) covered: one-click demo login, creating a document, formatting via keyboard shortcuts, autosave reaching "Saved", sharing as viewer, reload preserving `<strong>` and lists, the recipient seeing it under "Shared with me" and getting a read-only editor, and mobile layout at 390 px. A second scripted run covered diagrams: insert, edit via the dialog, invalid syntax showing the parser error, save, reload (stored as Mermaid source), and importing a `.md` with a mermaid fence. It caught a real bug in the first run: on mobile the header squeezed the title field to zero width (fixed by a compact header).

Earlier runs also covered the previous canvas; they no longer describe the app and were removed.

A run for the drawing guides, the figure library and the sheets used the production build:

- **Screen against paper:** 24 random documents (174 pages) were exported to PDF. Every page had the same text as its sheet, nothing fell in the margins and no heading was left alone at the end of a page.
- **Drawing:** guides while moving, resizing, drawing and dragging from the library, on the canvas and inside a drawing in the page; font and size changes seen by a second person, each one undo step.
- **Typing around page breaks:** arrow keys, deleting and undo across a break, two people at once, and other zoom levels.
- **Speed:** aligning among 512 shapes and typing at the top of a 48-page document stay at 60 frames per second in headless Chrome (p95 frame 16.8 ms).

It also found that a shape drawn over the page did not start selected, so `Enter` could not write in it.

A run for live editing used the production build with Alice, Bob and Carol in separate browsers, each behind a small proxy that could cut their connection:

- **Together:** typing in the same paragraph at once, cursors with names, title, formatting, undo of one's own changes only, and both people dragging different shapes.
- **Connection:** changes made offline by one person and online by another both survive; text typed right before leaving arrives.
- **Access:** viewer to editor and back without reloading, text refused by the server disappears, removal and deletion close the document right away.
- **Rest:** page moved by someone else, a canvas in the oldest format opened in two tabs on Postgres 17, dark mode, a 390 px screen, no cursors in print, and the Vite development server.
- **Speed:** with 512 shapes, typing, scrolling and receiving someone else's typing stay at 60 frames per second in headless Chrome (p95 frame 16.8 ms).

The same checks ran on the live site, as three people. There, removing access took 20 s to reach the browser, because of the hosting proxy, which no local run could show.

The local run found two problems the tests had not: two people could get the same color, and the header left no room for the title on phones.

An earlier run for the native canvas used the production build, as owner, editor and viewer:

- **Drawing:** every tool, area selection, group resize, colors, copy and paste, eraser, undo and redo, and drawing in the right place while zoomed.
- **Canvas and document:** move both ways, draw straight onto the page, edit in place, and undo each from the canvas and from the text.
- **Old scenes:** one stored in the previous format opens converted and is rewritten only on the first edit.
- **Touch and window size:** pinch to zoom with a drawing tool active, and undo after the window was narrowed and widened again.
- **Reading and export:** viewers cannot edit, a 390 px screen shows the drawing scaled down, and PDF and Markdown come out in light colors.
- **Speed:** 500 shapes dragged at once at 60 frames per second in headless Chrome (p95 frame 16.8 ms).

The same flow was re-run against the live deployment (owner creates and formats a document, shares it as view-only, reload preserves formatting, recipient gets a read-only editor), then the test document was deleted.
