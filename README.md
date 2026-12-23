# Dofa Docs

**Docs, done faster.** A document editor for product and engineering teams, with a whiteboard around the page: write, sketch next to the text, drag the sketch in, and share.

[![CI](https://github.com/Warphn/dofa-docs/actions/workflows/ci.yml/badge.svg)](https://github.com/Warphn/dofa-docs/actions/workflows/ci.yml)

![Writing in a document, dragging a sketch from the canvas onto the page, editing it there and opening the share dialog](docs/screenshots/demo.gif)

**[Open the live demo](https://dofa-docs.onrender.com)** and sign in with one click as Alice, Bob or Carol. It runs on a free plan, so the first visit after a quiet period takes about a minute to wake up. The accounts are public, so the examples are restored about once a day.

## What it does

- **Rich text on real A4 pages.** Page-break guides show where the PDF will break, because the editor and the PDF use the same layout.
- **A canvas around the page.** Sketch with Dofa's own hand-drawn tools and drag a drawing into the document, where it stays editable.
- **Diagrams as text.** Mermaid blocks with live preview.
- **Import and export.** `.docx`, `.md` and `.txt` in; PDF and Markdown out.
- **Sharing and teams.** Viewer and editor roles per document, plus team workspaces where every member can edit.
- **Autosave that never overwrites someone else's work,** templates for specs, RFCs and postmortems, and dark mode.

| Dark mode | Diagrams with live preview |
|---|---|
| ![Editor in dark mode](docs/screenshots/dark-mode.png) | ![Mermaid diagram editor](docs/screenshots/diagram-editor.png) |
| **View-only access** | **Templates** |
| ![Read-only document](docs/screenshots/view-only.png) | ![Template gallery](docs/screenshots/templates.png) |

## Engineering highlights

- **Lost updates are impossible.** Each save sends the version it was based on, and the update only applies if that version is still current. A stale save gets a 409 instead of replacing newer work. ([decision 8](docs/decisions.md#8-autosave-with-optimistic-concurrency-no-real-time-collaboration))
- **One access rule, resolved in one query.** Owner, team membership and share role are combined in a single pure function. Documents you cannot see return 404, so their existence is not revealed. ([database](docs/database/database.md#access-rule))
- **API docs that cannot drift.** One Zod schema per route validates the request, types the handler and generates the OpenAPI document. ([decision 3](docs/decisions.md#3-fastify--zod-type-provider))
- **A drawing engine that cannot lose your sketch.** Canvas and document share one SVG renderer. Drawings move between them with undo from either side, and the two saves are ordered so an element is never missing from both. ([frontend](docs/frontend.md#moving-drawings-without-losing-them))
- **Shared HTML is sanitized on the server** with an allowlist that mirrors the editor, which prevents stored XSS. ([decision 5](docs/decisions.md#5-store-content-as-sanitized-html))
- **Tests run real SQL, with no setup.** They use Postgres compiled to WebAssembly locally, and CI repeats the API suite on Postgres 17. ([testing](docs/testing.md))

**Stack:** TypeScript, React 19, TipTap, TanStack Query, Tailwind CSS 4 · Fastify 5, Zod, Drizzle ORM, PostgreSQL · Vitest, GitHub Actions, Render, Neon

## Run it

Requires Node.js 20 or later. There is no database to install: an embedded Postgres is used when `DATABASE_URL` is empty.

```bash
npm install
npm run dev      # web on http://localhost:5173, API on http://localhost:3000
npm test         # 427 tests, API and web
```

Demo accounts are `alice@example.com`, `bob@example.com` and `carol@example.com`, all with password `demo1234`. To try sharing, sign in as two people in different browsers.

To run the production build on a single port: `npm run build && npm start`, then open http://localhost:3000. Settings are listed in [`apps/api/.env.example`](apps/api/.env.example).

## API Documentation (Swagger)

The backend API is documented with **Swagger / OpenAPI**:

- **Local:** http://localhost:3000/api/docs
- **Live:** https://dofa-docs.onrender.com/api/docs

Run `POST /api/auth/login` there first; the browser keeps the session cookie for the other endpoints.

## Deploy

The app runs as one free [Render](https://render.com) web service, with the database on [Neon](https://neon.com)'s free plan.

1. Create a Neon project and copy its **direct** connection string (connection pooling off).
2. On Render, choose **New → Blueprint** and select this repository. Paste the string when asked for `DATABASE_URL`. If the service already exists, set the variable under **Environment** instead.

Migrations and demo data are applied on startup. On a public demo, set `DEMO_RESET_HOURS=24` to restore the examples daily. This **deletes** everything created with the demo accounts, so it is off by default.

## Limits and next steps

- **No live co-editing yet.** Conflicts are detected, not merged. This is the next step, using Yjs over WebSockets.
- No sign-up, comments or version history. Teams have no roles or member removal.
- Drawings are not merged: when two people change the same canvas, the second is asked to reload. Phones show drawings read-only.
- The canvas has no shape library, grouping, rotation or image pasting.

## Documentation

| Doc | Contents |
|---|---|
| [Architecture](docs/architecture.md) | Priorities, system overview, life of a save |
| [Decision log](docs/decisions.md) | Each choice with its alternatives and tradeoffs |
| [Backend](docs/backend.md) · [Frontend](docs/frontend.md) · [Database](docs/database/database.md) | How each part works |
| [Testing](docs/testing.md) | What each suite proves |
| [Built with AI](docs/ai-process.md) | How the work was split with an AI agent, and what had to be corrected |

Dofa started as a one-day technical challenge and was later relaunched as a portfolio project. [MIT license](LICENSE).
