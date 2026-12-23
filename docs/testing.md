# Testing

```bash
npm test            # all suites (API + web), from the repository root
npm run typecheck   # strict TypeScript for both apps
```

427 tests (119 API, 308 web). No database or browser setup is needed: API integration tests run against an in-memory Postgres (PGlite).

## Strategy

Test where the risk is: access control, data integrity and the save loop. UI rendering is verified manually (see below) because it changes fastest and breaks least silently.

| Layer | File | What it proves |
|---|---|---|
| Unit | [`access-control.test.ts`](../apps/api/src/lib/access-control.test.ts) | Owner/editor/viewer/no-access resolution, team members get edit access (stronger than a view-only share), each permission check |
| Unit | [`sanitize-html.test.ts`](../apps/api/src/lib/sanitize-html.test.ts) | Supported formatting survives; `<del>` becomes `<s>`; only `language-*` classes kept on `<code>`; scripts, event handlers and `javascript:` links are removed; embedded `data:image/*` images kept, remote/HTML/script image sources removed; only font-family styles kept; valid drawing blocks kept whole, invalid ones refused, drawing data removed from other blocks |
| Unit | [`file-to-html.test.ts`](../apps/api/src/modules/imports/file-to-html.test.ts) | .txt/.md/.docx conversion (a real .docx is built in memory), ` ```mermaid ` fences become diagram blocks, 415/400 errors |
| Integration | [`documents-and-sharing.test.ts`](../apps/api/test/documents-and-sharing.test.ts) | Full flow through HTTP + SQL: login, create, save, reopen, 409 on stale version, share as viewer (read OK, edit 403), upgrade to editor, non-owner cannot share/delete, unrelated user gets 404, revoke, delete |
| Integration | [`import.test.ts`](../apps/api/test/import.test.ts) | Multipart upload creates an owned document; sanitization of imported HTML; 413, 415, 401 |
| Unit | [`template-catalog.test.ts`](../apps/api/src/modules/templates/template-catalog.test.ts) | Every template only uses markup the editor supports (unchanged by the sanitizer), ids are unique |
| Integration | [`templates.test.ts`](../apps/api/test/templates.test.ts) | Listing, creating from a template (title + content), explicit title wins, unknown template → 400 |
| Integration | [`canvas.test.ts`](../apps/api/test/canvas.test.ts) | Canvas load/save, viewer read-only (403), no access (404), a save based on an outdated scene (409), invalid scene and non-embedded pictures (400), old format still returned but no longer accepted, size limit (413), canvas never included in the document payload |
| Unit | [`drawing.schemas.test.ts`](../apps/api/src/modules/canvas/drawing.schemas.test.ts) | A scene converted from the old format by the web app is accepted by the API |
| Integration | [`teams.test.ts`](../apps/api/test/teams.test.ts) | Seeded demo teams, create (name trimmed, empty → 400), add member by email (duplicate → 400, unknown email → 404, non-member → 404), create a document in a team (non-member → 404), members list and edit team documents without a share, non-members get 404 |
| Unit | [`demo-content.test.ts`](../apps/api/src/db/demo-content.test.ts) | Seeded documents survive the sanitizer unchanged; the seeded sketch is a valid canvas scene |
| Integration | [`seed.test.ts`](../apps/api/test/seed.test.ts) | Running the seed twice creates nothing new; Alice gets a document with a drawing and one she can only read |
| Integration | [`demo-reset.test.ts`](../apps/api/test/demo-reset.test.ts) | Restores vandalized examples after the interval and not before, keeps sessions valid, never touches accounts outside the demo |
| Unit | [`config.test.ts`](../apps/api/src/config.test.ts) | The demo reset is off by default; invalid intervals stop the startup |
| Integration | [`health.test.ts`](../apps/api/test/health.test.ts) | App boots, OpenAPI document is served |
| Unit (web) | [`document-link.test.ts`](../apps/web/src/editor/drawing/document-link.test.ts) | Moves between canvas and document with a real editor: undo and redo from either side, deletion, pasted copies, save and reopen; 60 random sequences of moves, undos and redos check that no element is lost or duplicated |
| Unit (web) | [`save-safety.test.ts`](../apps/web/src/drawing/model/save-safety.test.ts) | Which elements the canvas keeps saving and when the document must wait; a duplicate is resolved in favor of the document |
| Unit (web) | [`canvas-session.test.ts`](../apps/web/src/canvas/canvas-session.test.ts) | Revision sent with each save, stop on 409, copies kept and cleaned while a drawing changes place, undo in the text with the canvas hidden |
| Component (web) | [`DrawingTextEditor.test.tsx`](../apps/web/src/drawing/DrawingTextEditor.test.tsx) | The text box opens under StrictMode, keeps the text when removed or when the browser goes back, limits its length |
| Unit (web) | [`drawing-clipboard.test.ts`](../apps/web/src/drawing/drawing-clipboard.test.ts) | Where copies land on the same surface and on another one |
| Unit (web) | [`canvas-saver.test.ts`](../apps/web/src/canvas/canvas-saver.test.ts) | Debounce, one request at a time, retry after a failure, nothing sent without changes, unsaved drawings known until the server confirms |
| Unit (web) | [`drawing-store.test.ts`](../apps/web/src/drawing/model/drawing-store.test.ts) | Canvas history: one step per gesture, layer order restored, changes made by the document preserved, no second copy on redo |
| Unit (web) | [`geometry.test.ts`](../apps/web/src/drawing/model/geometry.test.ts) | Hit testing per element type and rotation, bounds, area selection |
| Unit (web) | [`transform.test.ts`](../apps/web/src/drawing/model/transform.test.ts) | Resizing (proportions, no flipping, minimum for labels), normalizing a drawing to its origin, text wrapping |
| Unit (web) | [`move.test.ts`](../apps/web/src/drawing/model/move.test.ts) | Attached lines follow moved shapes; a line dragged alone detaches |
| Unit (web) | [`arrow-binding.test.ts`](../apps/web/src/drawing/model/arrow-binding.test.ts) | Where arrows attach on each shape, and release when the shape is gone |
| Unit (web) | [`constrain.test.ts`](../apps/web/src/drawing/model/constrain.test.ts) | Shift constraints: squares and snapped angles |
| Unit (web) | [`shape-paths.test.ts`](../apps/web/src/drawing/model/shape-paths.test.ts) | Stable hand-drawn paths with finite coordinates, element creation, reading the drawing stored in a block (malformed data dropped) |
| Unit (web) | [`export-svg.test.ts`](../apps/web/src/drawing/export-svg.test.ts) | Valid SVG with light colors, typed text escaped, padding |
| Unit (web) | [`convert-legacy-scene.test.ts`](../apps/web/src/drawing/legacy/convert-legacy-scene.test.ts) | Scenes from the previous canvas: every element type, text in shapes, bound arrows, images, malformed data and API limits |
| Unit (web) | [`page-geometry.test.ts`](../apps/web/src/canvas/page-geometry.test.ts) | Canvas/screen coordinates, zoom around the pointer and its limits, page drag and recentering, grid background |
| Unit (web) | [`export-markdown.test.ts`](../apps/web/src/editor/export-markdown.test.ts) | Headings, inline formatting, lists, Mermaid fences, code language, links/quotes/rules/images, drawings as pictures; safe file names |
| Component (web) | [`ExportMenu.test.tsx`](../apps/web/src/components/ExportMenu.test.tsx) | Runs the chosen export and closes; Esc closes without exporting |
| Unit (web) | [`theme.test.ts`](../apps/web/src/theme/theme.test.ts) | A stored choice beats the system setting; no choice follows the system; invalid or unavailable storage falls back; applying a theme sets `data-theme` and `color-scheme` even when it cannot be stored |
| Component (web) | [`ConfirmDialog.test.tsx`](../apps/web/src/components/ConfirmDialog.test.tsx) | Confirm runs the action, Cancel does not, buttons disabled with a pending label while the action runs, failure message shown |
| Unit (web) | [`use-document-autosave.test.ts`](../apps/web/src/hooks/use-document-autosave.test.ts) | Debounce batching, version chaining, stop on 409, retry after network error, waiting for the canvas before a save |

Integration tests use Fastify's `inject` (no open ports) on the real app built by `buildApp`.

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

A run for the native canvas used the production build, as owner, editor and viewer:

- **Drawing:** every tool, area selection, group resize, colors, copy and paste, eraser, undo and redo, and drawing in the right place while zoomed.
- **Canvas and document:** move both ways, draw straight onto the page, edit in place, and undo each from the canvas and from the text.
- **Failures:** each of the two saves was cut off during a move, then the page was reloaded, and save conflicts were forced with a second user, on the text and on the drawings. No drawing was lost or duplicated.
- **Old scenes:** one stored in the previous format opens converted and is rewritten only on the first edit.
- **Touch and window size:** pinch to zoom with a drawing tool active, and undo after the window was narrowed and widened again.
- **Reading and export:** viewers cannot edit, a 390 px screen shows the drawing scaled down, and PDF and Markdown come out in light colors.
- **Speed:** 500 shapes dragged at once at 60 frames per second in headless Chrome (p95 frame 16.8 ms).

The same flow was re-run against the live deployment (owner creates and formats a document, shares it as view-only, reload preserves formatting, recipient gets a read-only editor), then the test document was deleted.
