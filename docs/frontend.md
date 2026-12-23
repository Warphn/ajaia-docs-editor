# Frontend

React 19 + Vite + TypeScript + Tailwind CSS 4, in [`apps/web`](../apps/web). Editor: [TipTap 3](https://tiptap.dev) (ProseMirror).

## Structure

```
apps/web/src
  api/          fetch client (ApiError with status + code) and response types
  auth/         useCurrentUser / useLogin / useLogout, RequireAuth route guard
  hooks/        TanStack Query hooks for documents & shares, useDocumentAutosave
  editor/       TipTap extensions, toolbar
    drawing/    drawing block in the document and its link with the canvas
    mermaid/    diagram block
  canvas/       infinite canvas around the page: viewport, page position, autosave
  drawing/      drawing engine shared by the canvas and the document
    model/      elements, geometry, history and save rules (plain TypeScript)
    legacy/     converter for scenes saved by the previous canvas
  components/   Button, Dialog (native <dialog>), ConfirmDialog, ShareDialog, AppHeader, badges…
  pages/        LoginPage, DocumentsPage, EditorPage (lazy-loaded)
```

## State

- **Server state** lives in TanStack Query (documents list, document, shares, current user). Mutations invalidate the affected queries. On login/logout the whole cache is cleared so one user's data never shows for another.
- **Editor state** is owned by TipTap while a document is open. The document query uses `staleTime: Infinity` so a background refetch can never reset the cursor; after each save the cached copy is replaced with the server response.
- **URL state:** the active tab (`?tab=shared`) and the selected team (`?team=<id>`), so both are linkable and survive reloads.

## Team workspaces ([`DocumentsPage.tsx`](../apps/web/src/pages/DocumentsPage.tsx))

A row of pills above the list switches between **Personal** (the existing *My documents* / *Shared with me* tabs) and each team the user belongs to; **New team** creates one and selects it. In a team, the list shows every document of the team, the member avatars open a dialog to add colleagues by email ([`TeamDialogs.tsx`](../apps/web/src/components/TeamDialogs.tsx)), and **New document**, **From template** and **Import file** create the document in that team. Owned team documents also appear under *My documents* with a team label, so nothing disappears from the personal view. Creating, importing or deleting refreshes both personal and team lists.

## Confirmations

Destructive actions ask inside the app, not with `window.confirm`: [`ConfirmDialog.tsx`](../apps/web/src/components/ConfirmDialog.tsx) builds on the shared native `<dialog>` (focus trap, Esc, backdrop), names the document, puts the initial focus on **Cancel** so a reflexive Enter never deletes anything, and shows a failed delete inside the dialog. Each `Dialog` gets its own title id (`useId`) so several dialogs on one page keep correct accessible names.

## Autosave ([`use-document-autosave.ts`](../apps/web/src/hooks/use-document-autosave.ts))

- Edits (content and title) are merged into one pending change set and saved 800 ms after the last keystroke; `Ctrl/Cmd+S` saves immediately.
- One request in flight at a time; edits typed during a save are sent right after it.
- Each save sends the last known `version`. On **409** autosave stops and a banner asks the user to reload, instead of silently overwriting a collaborator.
- On network/server errors the change set is kept and a "Retry save" action is shown.
- Leaving the page with unsaved changes triggers the browser's confirmation; navigating inside the app flushes pending edits.

Status is always visible next to the title: *Saved / Unsaved changes / Saving… / Not saved / Out of date*.

## Access in the UI

The API decides access; the UI only reflects `document.access`:
- **viewer:** editor is read-only, toolbar hidden, "View only" badge and a note naming the owner.
- **editor:** full editing; share dialog lists people but cannot change them. Members of the document's team get this access.
- **owner:** share dialog can add people by email, change roles and remove access.

## Design

Engineering-paper look: the document is a white sheet on a dotted canvas; everything else is quiet. IBM Plex Sans (UI and content) and IBM Plex Mono (code). Color tokens are defined once in [`styles.css`](../apps/web/src/styles.css) (`@theme`), and components use only tokens, so the dark theme is the same tokens with other values. Lists of documents are table-like rows rather than card grids, so titles, owners and dates scan quickly.

**Dark mode** ([`theme.ts`](../apps/web/src/theme/theme.ts)): `data-theme="dark"` on `<html>` switches the tokens. Without a stored choice the system setting applies (and is followed live); the header button stores `light`/`dark` in `localStorage`. An inline script in [`index.html`](../apps/web/index.html) applies the theme before the first paint, so there is no light flash. Details:
- Dark values only apply on `screen`, so print/PDF always uses the light page.
- `on-accent` is the text color on filled buttons (white in light, near-black in dark, where the primary blue must be light enough to read as link text); code blocks have their own tokens.
- Mermaid diagrams and pictures of older drawings stay light (white background), like a pasted picture: no re-rendering, and they print as shown.
- Drawings follow the theme: colors are stored by name (`ink`, `red`, …) and resolved by CSS variables. Print and exported files always use the light values.
- In the editor on small screens the toggle is hidden from the header (the title needs the room); it stays on the documents list.
- Palette checked against WCAG AA: body text ≥ 13:1, muted ≥ 7:1, faint text and links ≥ 4.5:1.

Accessibility basics: semantic landmarks, labelled controls and icon buttons, `role="status"` for save state, `role="alert"` for errors, visible focus ring, native `<dialog>` (focus trap + Esc), reduced-motion respected, responsive down to 360 px.

## Canvas around the page

On screens ≥ 768 px the editor is an infinite canvas with the document page on it ([`CanvasWorkspace.tsx`](../apps/web/src/canvas/CanvasWorkspace.tsx)). It is Dofa's own drawing engine ([decision 24](./decisions.md#24-native-canvas-instead-of-excalidraw)).

### Drawing engine ([`drawing/`](../apps/web/src/drawing))

- **Elements:** rectangle, diamond, ellipse, arrow, line, freehand stroke, text and image (images only come from converted scenes) ([`types.ts`](../apps/web/src/drawing/model/types.ts)). Arrow ends dropped on a shape stay attached to it.
- **One renderer:** SVG, for the canvas, the document and the exports. [roughjs](https://roughjs.com) and [perfect-freehand](https://github.com/steveruizok/perfect-freehand) produce the hand-drawn paths; each element keeps a seed, so it wobbles the same way on every render. Text uses Excalifont (OFL-1.1, self-hosted).
- **One behavior:** [`use-drawing-surface.ts`](../apps/web/src/drawing/use-drawing-surface.ts) turns pointer and keyboard input into changes, both on the canvas and inside a drawing in the document, so tools work the same in both.
- **History:** the canvas records what each gesture changed, not snapshots, so its undo does not erase what the document moved in or out. Drawings in the document use the editor's (ProseMirror) history.

### Tools and shortcuts

The tools are always in the top toolbar. While a drawing tool is active or a shape is selected, line color, background, width and dashes take the place of the text formatting.

| Key | Tool | Key | Tool |
|---|---|---|---|
| `V` | Select | `A` | Arrow |
| `H` | Hand (move around) | `L` | Line |
| `R` | Rectangle | `P` | Pencil |
| `D` | Diamond | `T` | Text |
| `O` | Ellipse | `E` | Eraser |

Space or the middle button pans, scroll pans, `Ctrl/Cmd` + scroll zooms, and two fingers do both on a touch screen. `Shift` keeps proportions and snaps lines to 15° steps. `Enter` edits a selected shape's text. Shortcuts apply only while the canvas or a drawing has the focus, so typing in the page never draws.

### Page and view

- **One moving layer:** page and drawings are children of one DOM element moved by one CSS transform, written straight to the DOM ([`use-viewport.ts`](../apps/web/src/canvas/use-viewport.ts)). Scrolling renders nothing in React, and the two cannot drift apart. In headless Chrome, dragging 500 shapes at once stays at 60 frames per second (p95 frame 16.8 ms).
- **Move / lock / reset:** drag the handle above the page; **Lock page** disables it (a per-browser preference, so it never affects collaborators); **Reset position** puts the page back and recenters. The position is saved with the drawings.
- **Cursor following:** typing near the bottom pans the canvas (`handleScrollToSelection`) instead of letting the browser scroll elements.
- **Viewers** can pan and zoom, not edit.

### Drawings in the document ([`editor/drawing/`](../apps/web/src/editor/drawing))

- A drawing is a TipTap block: `<div data-type="drawing" data-drawing-id="…" data-drawing="[elements as JSON]">`. **Double-click** it (or **Edit drawing**) to edit in place.
- Dragging shapes onto the page moves them into the document, between blocks and never inside a paragraph. Dropping them on an existing drawing joins it, and a shape drawn over the page becomes a block.
- Dragging a drawing within the page reorders it; dragging it out returns it to the canvas.
- Drawings **move, they are never copied**: each element lives in exactly one place. A pasted copy of a drawing block gets new ids.
- Below 768 px there is no canvas; drawings in the document are shown read-only and shrink with the page.

### Moving drawings without losing them

**Undo works from either side.** A move is recorded in the canvas history and marked in the document by a doc-level attribute, `transferId`, which is never serialized. When the document's undo or redo changes it, the canvas knows that a move was crossed, as opposed to a deletion, and follows ([`document-link.ts`](../apps/web/src/editor/drawing/document-link.ts)).

**Saving is safe across two requests** ([`save-safety.ts`](../apps/web/src/drawing/model/save-safety.ts)):

- The canvas keeps saving an element that left until the document holding it is saved.
- The document waits for the canvas before saving without an element that moved there.
- The canvas never waits, so the two cannot deadlock. The worst case is a duplicate, resolved on load in favor of the document.
- A canvas save based on drawings someone else has changed is refused (409). Saving stops and the page asks to reload, like the document does.
- A drawing found in both places on load stays saved on the canvas until this session saves the document, because the loaded document may be the older of the two.

These rules live in [`canvas-session.ts`](../apps/web/src/canvas/canvas-session.ts), which lasts as long as the editor: narrowing the window hides the canvas, but undoing in the text can still return a drawing to it.

### Persistence, export and old scenes

- The canvas autosaves 1 s after the last change, one request at a time ([`canvas-saver.ts`](../apps/web/src/canvas/canvas-saver.ts)). A failure shows **Drawings not saved**.
- Scenes saved by the previous canvas are [converted](../apps/web/src/drawing/legacy/convert-legacy-scene.ts) when the document opens and stored in the new format on the first edit. Colors become solid, so see-through shapes are placed behind what they covered; cropped and flipped pictures are wrapped in an SVG that shows them as before. Pictures of drawings included earlier stay pictures.
- **Export PDF:** `window.print()` with a print stylesheet that hides the app chrome and the canvas around the page; the document title becomes the PDF file name.
- **Export Markdown:** [`export-markdown.ts`](../apps/web/src/editor/export-markdown.ts) converts `editor.getHTML()` (so unsaved edits are included) with Turndown and downloads `<title>.md`; drawings become embedded SVG pictures. In the canvas layout it is a button next to **Export PDF**; on small screens both formats sit behind one **Export** menu ([`ExportMenu.tsx`](../apps/web/src/components/ExportMenu.tsx)). See [decision 19](./decisions.md#19-markdown-export-in-the-browser-with-turndown).

## Pages: what you see is what you export

The sheet is **A4 (210 mm) with 25 mm margins** on screen and in print ([`page-format.ts`](../apps/web/src/editor/page-format.ts)), so lines wrap at the same place. A `ResizeObserver` counts how many 247 mm content areas the text fills and draws dashed **page-break guides** where the PDF will start a new page ([`PageBreakGuides.tsx`](../apps/web/src/editor/PageBreakGuides.tsx)); the sheet grows a whole page at a time. In print, `@page { size: A4; margin: 0 }` removes the browser's header/footer (date, URL, page count) and the sheet's padding is repeated on every page with `box-decoration-break: clone`. Verified by generating PDFs with headless Chrome: the first line after each guide is the first line of the next PDF page. Caveat: an image that does not fit at the bottom of a page moves to the next one, shifting later breaks slightly.

## Fonts

TipTap's `TextStyle` + `FontFamily` with six options ([`font-options.ts`](../apps/web/src/editor/font-options.ts)): the default IBM Plex Sans, Arial, Times New Roman, Georgia, Courier New (installed on Windows/macOS) and Roboto (Google Fonts). Stored as `<span style="font-family: …">`; the API sanitizer accepts only font names in that style.

## Diagrams

A custom TipTap node ([`mermaid-diagram-extension.ts`](../apps/web/src/editor/mermaid/mermaid-diagram-extension.ts)) stores only the Mermaid **source** as `<div data-type="mermaid" data-source="…">`; the SVG is rendered on display. Editors open a dialog with source and live preview (debounced 300 ms) and starter examples; invalid syntax shows the parser error instead of breaking the document. Mermaid runs with `securityLevel: "strict"`, is loaded on demand (only when a document contains a diagram), and renders through a queue because it keeps global state.

## Bundle

The editor route is code-split with `React.lazy`, so the login page and the list load ≈ 100 kB gzip of JavaScript. The canvas costs about 34 kB gzip and its workspace is loaded only in the canvas layout, and Mermaid loads only when a document contains a diagram. Opening a document downloads 286 kB of JS/CSS (gzip, production build), plus a 25 kB font when there is drawn text.
