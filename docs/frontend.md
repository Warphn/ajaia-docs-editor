# Frontend

React 19 + Vite + TypeScript + Tailwind CSS 4, in [`apps/web`](../apps/web). Editor: [TipTap 3](https://tiptap.dev) (ProseMirror).

## Structure

```
apps/web/src
  api/          fetch client (ApiError with status + code) and response types
  auth/         useCurrentUser / useLogin / useLogout, RequireAuth route guard
  hooks/        TanStack Query hooks for documents & shares
  live/         live document: connection, canvas store, title, undo, presence
  editor/       TipTap extensions, toolbar
    drawing/    drawing block in the document and moves to and from the canvas
    pagination/ A4 sheets: measuring the text and placing page breaks
    mermaid/    diagram block
  canvas/       infinite canvas around the page: viewport, page position, controls
  drawing/      drawing engine shared by the canvas and the document
    model/      elements and geometry (plain TypeScript)
    legacy/     converter for scenes saved by the previous canvas
  documents/    documents page: sidebar, templates, cards with thumbnails
  components/   Button, Menu, Dialog (native <dialog>), ConfirmDialog, ShareDialog, AppHeader, badges…
  landing/      the landing page's live pieces: drawing board, two windows, sheets, diagram
  pages/        LandingPage, LoginPage, EditorPage (lazy-loaded), DocumentsPage
```

## State

- **Server state** lives in TanStack Query (documents list, document, shares, current user). Mutations invalidate the affected queries. On login/logout the whole cache is cleared so one user's data never shows for another.
- **Open document:** text, title and drawings live in one Yjs document, shared with everyone who has it open. TanStack Query only holds who owns it and what the current user may do.
- **URL state:** the active tab (`?tab=shared`) and the selected team (`?team=<id>`), so both are linkable and survive reloads.

## Landing page and sign-in ([`landing/`](../apps/web/src/landing))

`/` shows the product instead of describing it ([decision 28](./decisions.md#28-a-landing-page-made-of-the-product)). Each piece runs the app's own code, in memory and without an account:

- **Board** ([`BlueprintBoard.tsx`](../apps/web/src/landing/BlueprintBoard.tsx)): the drawing engine with the same tools, guides, library and undo. [`hero-board.ts`](../apps/web/src/landing/hero-board.ts), plain functions, decides what is on the page and how much room the text makes. It needs a mouse and 1200 px; other screens show the page with the drawing in it, so touch scrolling is never captured.
- **Sheets** use the editor's `flowIntoPages`, and **diagrams** the editor's Mermaid renderer, downloaded only when that section is near the screen.
- **Two windows** are the exception: one text shown twice in the same browser, and the page says so.

`/login` offers the three demo people first, one click each; the email form is folded below. After signing in, people return to the page that asked for it.

## Documents page ([`documents/`](../apps/web/src/documents))

A sidebar holds the places where documents are: **My documents**, **Shared with me** and each team (a row that scrolls on small screens). The current one is in the URL. In a team, the list shows every document of the team, and the member avatars open a dialog to add colleagues by email ([`TeamDialogs.tsx`](../apps/web/src/components/TeamDialogs.tsx)). Owned team documents also appear under *My documents* with a team label.

- **Starting:** a blank sheet, a file to import, or a template shown as the sheet it gives. The new document goes to the place that is open.
- **Thumbnails** ([decision 29](./decisions.md#29-thumbnails-drawn-in-the-browser)): each card is a small window onto the document's canvas, with the page and the drawings beside it. [`preview-frame.ts`](../apps/web/src/documents/preview-frame.ts) decides what fits; [`PreviewContent.tsx`](../apps/web/src/documents/PreviewContent.tsx) turns the stored HTML into React elements for a short list of tags, without injecting HTML.
- **Search** filters the titles of the place that is open, without minding accents. `/` goes to it.

## Confirmations

Destructive actions ask inside the app, not with `window.confirm`: [`ConfirmDialog.tsx`](../apps/web/src/components/ConfirmDialog.tsx) builds on the shared native `<dialog>` (focus trap, Esc, backdrop), names the document, puts the initial focus on **Cancel** so a reflexive Enter never deletes anything, and shows a failed delete inside the dialog. Each `Dialog` gets its own title id (`useId`) so several dialogs on one page keep correct accessible names.

## Live editing ([`live/`](../apps/web/src/live))

[`live-session.ts`](../apps/web/src/live/live-session.ts) is an open document: the Yjs copy, the connection, the undo history and who else is there. It has three shared parts: `content` (the text), `canvas` (one entry per shape) and `details` (title and page position).

- **Text** goes through TipTap's collaboration extension; other people's cursors and selections show their name and color.
- **Canvas** ([`canvas-store.ts`](../apps/web/src/live/canvas-store.ts)): each gesture writes only the shapes it changed, so two people moving different shapes both keep their move. For the same shape, or the same drawing inside the page, the last change wins.
- **Undo** is one history for text and drawings, and only contains what this person did.
- **Offline:** changes stay in the tab and merge when the connection returns. A notice appears after 2 s, closing the tab asks for confirmation, and leaving the document inside the app finishes sending in the background.
- **Losing edit access** reopens the document, so changes the server refused do not stay on that screen alone.
- **Page position:** when someone else moves the page, the view moves with it, so the text being read stays still.
- **Idle tabs** disconnect after 10 minutes and reconnect on the next movement, so a forgotten tab does not keep the free server awake.

The header shows *Saved / Saving… / Offline* and up to three other people. "Saved" means the server has the change; it stores it within 2 to 10 s.

## Access in the UI

The API decides access; the UI only reflects `document.access`:
- **viewer:** editor is read-only, toolbar hidden, "View only" badge and a note naming the owner.
- **editor:** full editing; share dialog lists people but cannot change them. Members of the document's team get this access.
- **owner:** share dialog can add people by email, change roles and remove access.

## Design

Engineering-paper look: the document is a white sheet on a dotted canvas; everything else is quiet. Landing page and sign-in are the loud part: blueprint blue, white hand-drawn lines and the yellow of the logo. IBM Plex Sans (UI and content), IBM Plex Sans Condensed (large headings) and IBM Plex Mono (code). Color tokens are defined once in [`styles.css`](../apps/web/src/styles.css) (`@theme`), and components use only tokens, so the dark theme is the same tokens with other values. Everything that floats (menus, tool palette, view controls) shares one panel style.

**Scopes:** drawings store color names, so a CSS class changes the palette of everything inside it. `.blueprint` gives white lines on blue and `.always-light` gives paper that stays light in any theme; that is how a shape changes color when it enters the page.

**Dark mode** ([`theme.ts`](../apps/web/src/theme/theme.ts)): `data-theme="dark"` on `<html>` switches the tokens. Without a stored choice the system setting applies (and is followed live); the account menu stores `light`/`dark` in `localStorage`. An inline script in [`index.html`](../apps/web/index.html) applies the theme before the first paint, so there is no light flash. Details:
- Dark values only apply on `screen`, so print/PDF always uses the light page.
- `on-accent` is the text color on filled buttons (white in light, near-black in dark, where the primary blue must be light enough to read as link text); code blocks have their own tokens.
- Mermaid diagrams and pictures of older drawings stay light (white background), like a pasted picture: no re-rendering, and they print as shown.
- Drawings follow the theme: colors are stored by name (`ink`, `red`, …) and resolved by CSS variables. Print and exported files always use the light values.
- The toggle is in the account menu. In the editor on small screens that menu is hidden (the title needs the room); it stays on the documents page.
- Palette checked against WCAG AA: body text ≥ 13:1, muted ≥ 7:1, faint text and links ≥ 4.5:1.

Accessibility basics: semantic landmarks, labelled controls and icon buttons, `role="status"` for save state, `role="alert"` for errors, visible focus ring, native `<dialog>` (focus trap + Esc), reduced-motion respected, responsive down to 360 px.

## Canvas around the page

On screens ≥ 768 px the editor is an infinite canvas with the document page on it ([`CanvasWorkspace.tsx`](../apps/web/src/canvas/CanvasWorkspace.tsx)). It is Dofa's own drawing engine ([decision 24](./decisions.md#24-native-canvas-instead-of-excalidraw)).

### Drawing engine ([`drawing/`](../apps/web/src/drawing))

- **Elements:** rectangle, diamond, ellipse, the library's figures, arrow, line, freehand stroke, text and image (images only come from converted scenes) ([`types.ts`](../apps/web/src/drawing/model/types.ts)). Arrow ends dropped on a shape stay attached to it.
- **One renderer:** SVG, for the canvas, the document and the exports. [roughjs](https://roughjs.com) and [perfect-freehand](https://github.com/steveruizok/perfect-freehand) produce the hand-drawn paths; each element keeps a seed, so it wobbles the same way on every render. Text uses Excalifont (OFL-1.1, self-hosted).
- **One behavior:** [`use-drawing-surface.ts`](../apps/web/src/drawing/use-drawing-surface.ts) turns pointer and keyboard input into changes, both on the canvas and inside a drawing in the document, so tools work the same in both.
- **History:** one gesture is one undo step, in the history shared with the text.
- **Alignment guides** ([`align.ts`](../apps/web/src/drawing/model/align.ts)): while a shape is moved, resized, drawn or dragged from the library, its sides and middle snap to those of the other shapes on screen, within 6 screen pixels, and a line shows what it is aligned with. Holding `Ctrl/Cmd` turns this off. Arrows, lines and freehand strokes are not aligned to: their boxes mean nothing to the eye.
- **Figure library** ([`figures.ts`](../apps/web/src/drawing/model/figures.ts)): 16 figures for software diagrams, each one a single shape with a label ([decision 27](./decisions.md#27-library-figures-are-shapes-not-groups)). Click one and then the canvas, or drag it to the canvas or the page.
- **Fonts** ([`fonts.ts`](../apps/web/src/drawing/model/fonts.ts)): labels and texts use the handwriting or any font of the document text, stored by name. A font is loaded before it is applied, because the size of a text is stored with it.

### Tools and shortcuts

From 1024 px, the tools are in a palette beside the page; below that, where the palette would cover the page, they are in the top toolbar. While a drawing tool is active or a shape is selected, font, font size, line color, background, width and dashes take the place of the text formatting.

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
- **Move / lock / reset:** drag the handle above the page; **Lock page** disables it (a per-browser preference, so it never affects collaborators); **Reset position** puts the page back and recenters. The position is shared with everyone in the document.
- **Cursor following:** typing near the bottom pans the canvas (`handleScrollToSelection`) instead of letting the browser scroll elements.
- **Viewers** can pan and zoom, not edit.

### Drawings in the document ([`editor/drawing/`](../apps/web/src/editor/drawing))

- A drawing is a TipTap block: `<div data-type="drawing" data-drawing-id="…" data-drawing="[elements as JSON]">`. **Double-click** it (or **Edit drawing**) to edit in place.
- Dragging shapes onto the page moves them into the document, between blocks and never inside a paragraph. Dropping them on an existing drawing joins it, and a shape drawn over the page becomes a block.
- Dragging a drawing within the page reorders it; dragging it out returns it to the canvas.
- Drawings **move, they are never copied**: each element lives in exactly one place. A pasted copy of a drawing block gets new ids.
- Below 768 px there is no canvas; drawings in the document are shown read-only and shrink with the page.

### Moving drawings without losing them

A move ([`drawing-transfer.ts`](../apps/web/src/editor/drawing/drawing-transfer.ts)) changes canvas and document in one undo step, so it can be undone from either side.

Yjs skips the parts of an undo that someone else has changed since. For text that is right, but a shape could leave the document without returning to the canvas, or come back twice. After every undo and redo, [`undo-safety.ts`](../apps/web/src/live/undo-safety.ts) applies two rules:

- Undo may only remove shapes that the undone step created. Any other shape that disappeared returns to the canvas.
- A shape is in one place. If it came back twice, the first in the document is kept (the server does the same when it stores).

### Export and old scenes

- Scenes saved by the previous canvas are [converted](../apps/web/src/drawing/legacy/convert-legacy-scene.ts) when the document is opened by someone who can edit it, and stored in the new format. Two browsers converting at once give the same result. Colors become solid, so see-through shapes are placed behind what they covered; cropped and flipped pictures are wrapped in an SVG that shows them as before. Pictures of drawings included earlier stay pictures.
- **Export PDF:** `window.print()` with a print stylesheet that hides the app chrome and the canvas around the page; the document title becomes the PDF file name.
- **Export Markdown:** [`export-markdown.ts`](../apps/web/src/editor/export-markdown.ts) converts `editor.getHTML()` with Turndown and downloads `<title>.md`; drawings become embedded SVG pictures. The handwriting travels inside them; other fonts are named, and replaced by a similar one where they are missing. Both formats are in the **Export** menu of the header ([`ExportMenu.tsx`](../apps/web/src/components/ExportMenu.tsx)). See [decision 19](./decisions.md#19-markdown-export-in-the-browser-with-turndown).

## Pages: what you see is what you export

The document is shown as separate **A4 sheets with 25 mm margins**, the same as the printed page ([`page-format.ts`](../apps/web/src/editor/page-format.ts)), so lines wrap at the same place and each sheet holds what its printed page will. It is still one editor and one flow of text ([decision 26](./decisions.md#26-separate-a4-sheets-in-the-editor)).

After each change, in the same frame:

1. [`measure-blocks.ts`](../apps/web/src/editor/pagination/measure-blocks.ts) measures the blocks as if there were no page breaks. Lines are looked for only in texts that cross the end of a page.
2. [`page-flow.ts`](../apps/web/src/editor/pagination/page-flow.ts), a plain function, decides what starts each page.
3. [`pagination-extension.ts`](../apps/web/src/editor/pagination/pagination-extension.ts) shows it with decorations that push that content down, past the margins and the space between sheets.

In print, the decorations become forced page breaks. `@page { size: A4; margin: 0 }` removes the browser's header/footer (date, URL, page count) and the sheet's padding is repeated on every page with `box-decoration-break: clone`. Small screens have no sheets, and the browser decides where the printed pages break.

## Fonts

TipTap's `TextStyle` + `FontFamily` with six options ([`font-options.ts`](../apps/web/src/editor/font-options.ts)): the default IBM Plex Sans, Arial, Times New Roman, Georgia, Courier New (installed on Windows/macOS) and Roboto (Google Fonts). Stored as `<span style="font-family: …">`; the API sanitizer accepts only font names in that style.

## Diagrams

A custom TipTap node ([`mermaid-diagram-extension.ts`](../apps/web/src/editor/mermaid/mermaid-diagram-extension.ts)) stores only the Mermaid **source** as `<div data-type="mermaid" data-source="…">`; the SVG is rendered on display. Editors open a dialog with source and live preview (debounced 300 ms) and starter examples; invalid syntax shows the parser error instead of breaking the document. Mermaid runs with `securityLevel: "strict"`, is loaded on demand (only when a document contains a diagram), and renders through a queue because it keeps global state.

## Bundle

Landing, sign-in and editor are code-split with `React.lazy`. JS and CSS (gzip, production build): landing 153 kB, sign-in 135 kB, documents page 133 kB with its thumbnails. The canvas costs about 40 kB gzip and its workspace is loaded only in the canvas layout, and Mermaid (up to 690 kB, depending on the diagrams) loads only when there is a diagram to draw: in a document, or in a thumbnail once the browser is idle. Phones never load it for thumbnails. Opening a document downloads 352 kB, plus a 25 kB font when there is drawn text. Live editing accounts for 56 kB of it.
