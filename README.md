# Dofa Docs

**Docs, done faster.** A document editor for product and engineering teams, with a whiteboard around the page: write together in real time, sketch next to the text, drag the sketch in, and share.

[![CI](https://github.com/Warphn/dofa-docs/actions/workflows/ci.yml/badge.svg)](https://github.com/Warphn/dofa-docs/actions/workflows/ci.yml)

![The landing page: a sketch draws itself on blueprint paper, is dragged into a document and joined by a figure from the library](docs/screenshots/landing.gif)

**[Open the live demo](https://dofa-docs.onrender.com)**: the first page is a working board, no account needed. Then come in with one click as Alice, Bob or Carol. It runs on a free plan, so the first visit after a quiet period takes about a minute to wake up. The accounts are public, so the examples are restored about once a day.

![Writing in a document, dragging a sketch from the canvas onto the page, editing it there and opening the share dialog](docs/screenshots/demo.gif)

![Two people editing the same document side by side, each seeing the other's cursor, text and drawing as they happen](docs/screenshots/live-editing.gif)

![Building an architecture diagram from the figure library: figures snap to each other with alignment guides, are connected with arrows and dragged into the document](docs/screenshots/figure-library.gif)

## What it does

- **Live editing.** Everyone with the document open sees text, title and drawings change as they happen, with each person's cursor and name. Work done offline is merged when the connection returns.
- **Rich text on real A4 pages.** The document is a stack of sheets, and each one is exactly a page of the PDF.
- **A canvas around the page.** Sketch with Dofa's own hand-drawn tools and drag a drawing into the document, where it stays editable. Shapes snap to each other with alignment guides, and a library has figures for software diagrams: databases, queues, services and more.
- **Diagrams as text.** Mermaid blocks with live preview.
- **Import and export.** `.docx`, `.md` and `.txt` in; PDF and Markdown out.
- **Sharing and teams.** Viewer and editor roles per document, plus team workspaces where every member can edit.
- **Templates** for specs, RFCs and postmortems, thumbnails of each document with its drawings, and dark mode.

| Documents | Diagrams with live preview |
|---|---|
| ![Documents page: templates to start from and a thumbnail of each document with its drawings](docs/screenshots/documents.png) | ![Mermaid diagram editor](docs/screenshots/diagram-editor.png) |
| **View-only access** | **Dark mode** |
| ![Read-only document](docs/screenshots/view-only.png) | ![Editor in dark mode](docs/screenshots/dark-mode.png) |

## Engineering highlights

- **Simultaneous edits merge instead of competing.** Text, title and drawings are one [Yjs](https://yjs.dev) document per page, so two people can change the same paragraph or canvas and both keep their work. Undo only takes back what you did. ([decision 25](docs/decisions.md#25-live-editing-with-yjs-on-the-same-server))
- **The server does not trust live changes.** Every change is checked before anyone else receives it, names in the presence list come from the session, and losing access disconnects the person right away. ([backend](docs/backend.md#live-editing))
- **One access rule, resolved in one query.** Owner, team membership and share role are combined in a single pure function. Documents you cannot see return 404, so their existence is not revealed. ([database](docs/database/database.md#access-rule))
- **API docs that cannot drift.** One Zod schema per route validates the request, types the handler and generates the OpenAPI document. ([decision 3](docs/decisions.md#3-fastify--zod-type-provider))
- **A drawing engine that does not lose your sketch.** Canvas and document share one SVG renderer, and a move between them is one change with one undo step. Thousands of random sequences of moves and undos by two people check that no shape disappears. ([frontend](docs/frontend.md#moving-drawings-without-losing-them))
- **Shared HTML is sanitized on the server** with an allowlist that mirrors the editor, which prevents stored XSS. ([decision 5](docs/decisions.md#5-store-content-as-sanitized-html))
- **Tests run real SQL, with no setup.** They use Postgres compiled to WebAssembly locally, and CI repeats the API suite on Postgres 17. ([testing](docs/testing.md))

**Stack:** TypeScript, React 19, TipTap, Yjs, TanStack Query, Tailwind CSS 4 · Fastify 5, Hocuspocus (WebSocket), Zod, Drizzle ORM, PostgreSQL · Vitest, GitHub Actions, Render, Neon

## Run it

Requires Node.js 20 or later. There is no database to install: an embedded Postgres is used when `DATABASE_URL` is empty.

```bash
npm install
npm run dev      # web on http://localhost:5173, API on http://localhost:3000
npm test         # 654 tests, API and web
```

Demo accounts are `alice@example.com`, `bob@example.com` and `carol@example.com`, all with password `demo1234`. To try live editing, sign in as two people in different browsers and open a document shared between them, such as **Welcome to Dofa** (Alice and Bob).

To run the production build on a single port: `npm run build && npm start`, then open http://localhost:3000. Settings are listed in [`apps/api/.env.example`](apps/api/.env.example).

## API Documentation (Swagger)

The backend API is documented with **Swagger / OpenAPI**:

- **Local:** http://localhost:3000/api/docs
- **Live:** https://dofa-docs.onrender.com/api/docs

Run `POST /api/auth/login` there first; the browser keeps the session cookie for the other endpoints. Document content is edited over the WebSocket at `/api/collaboration`, which Swagger lists and [backend](docs/backend.md#live-editing) explains.

## Deploy

The app runs as one free [Render](https://render.com) web service, with the database on [Neon](https://neon.com)'s free plan.

1. Create a Neon project and copy its **direct** connection string (connection pooling off).
2. On Render, choose **New → Blueprint** and select this repository. Paste the string when asked for `DATABASE_URL`. If the service already exists, set the variable under **Environment** instead.

Migrations and demo data are applied on startup. On a public demo, set `DEMO_RESET_HOURS=24` to restore the examples daily. This **deletes** everything created with the demo accounts, so it is off by default.

## Limits and next steps

- **One server.** Live editing keeps open documents in the memory of a single instance. Running several would need Redis between them ([decision 25](docs/decisions.md#25-live-editing-with-yjs-on-the-same-server)).
- No sign-up, comments or version history. Teams have no roles or member removal.
- When two people change the same shape, or the same drawing inside the page, at the same moment, the last change wins. Phones show drawings read-only.
- The canvas has no grouping, rotation or image pasting, and the figure library is fixed.

## Documentation

| Doc | Contents |
|---|---|
| [Architecture](docs/architecture.md) | Priorities, system overview, life of a change |
| [Decision log](docs/decisions.md) | Each choice with its alternatives and tradeoffs |
| [Backend](docs/backend.md) · [Frontend](docs/frontend.md) · [Database](docs/database/database.md) | How each part works |
| [Testing](docs/testing.md) | What each suite proves |
| [Built with AI](docs/ai-process.md) | How the work was split with an AI agent, and what had to be corrected |

Dofa started as a one-day technical challenge and was later relaunched as a portfolio project. [MIT license](LICENSE).
