# Architecture

## Product slice

**Dofa is a lightweight document editor for product and engineering teams.** It targets tech teams because their daily deliverables (feature specs, RFCs, status updates, postmortems) are document-shaped and repetitive.

Priorities, in order:

1. **A complete, reliable core loop:** sign in → create/import → write with formatting → edit together → share → recipient opens it. Every step works end to end, persists, and handles errors explicitly.
2. **Access logic that is correct by construction:** one access rule, enforced on the server, tested through HTTP and SQL.
3. **A deployed build anyone can try in minutes:** one URL, seeded accounts, no setup.
4. **Tech-team differentiators**, only on top of a working deployed core: document templates for recurring deliverables, then Mermaid diagrams, the canvas, team workspaces (one person, several projects), and live editing.

Deliberately not built (see [decisions](./decisions.md) and the README for the full list): comments, version history, sign-up.

## System overview

```mermaid
flowchart LR
  subgraph Browser
    SPA["React SPA<br/>TipTap editor and canvas<br/>Yjs copy of the open document"]
  end
  subgraph Render["Render web service (Node 22)"]
    Fastify["Fastify API<br/>/api/*"]
    Live["Live editing (Hocuspocus)<br/>/api/collaboration<br/>Yjs copy of each open document"]
    Static["Static SPA hosting<br/>(index.html fallback)"]
    Swagger["Swagger UI<br/>/api/docs"]
  end
  DB[("Postgres<br/>Neon free plan")]

  SPA -- "fetch /api (httpOnly session cookie)" --> Fastify
  SPA -. "GET /, /documents/*" .-> Static
  SPA <-- "WebSocket: changes, cursors, names" --> Live
  Fastify -- Drizzle ORM --> DB
  Live -- "load on open, store every 2 to 10 s" --> DB
```

- **One deployable unit.** Fastify serves the JSON API, the live-editing WebSocket and the built React app from the same origin: one service, no CORS, cookies just work. Locally, Vite proxies `/api` to the API to reproduce the same-origin setup.
- **Monorepo** with npm workspaces: [`apps/api`](../apps/api) and [`apps/web`](../apps/web). One `npm install`, `npm run dev`, `npm test`.

## Life of a change

1. Opening a document loads its owner and access over HTTP, then connects to `/api/collaboration`. The server checks the session and the access, loads the Yjs document and sends it.
2. A keystroke, a new title or a moved shape changes the local Yjs copy, so it shows at once, and is sent as a small update.
3. The server merges the update into its copy. Changes from viewers are refused, and content the editor could not have produced is removed before anyone else receives it.
4. Everyone else with the document open receives the update, and their editor and canvas change in place.
5. The server stores the document 2 s after the last change, and at least every 10 s while people keep typing: the Yjs state, plus title, HTML and canvas as readable copies for lists and exports.

Creating, importing, sharing and deleting are ordinary HTTP requests. The ones that change access also end the live access of whoever is affected; their browser asks again and gets the new one.

## Module map

| Concern | Where | Notes |
|---|---|---|
| Access rules | `apps/api/src/lib/access-control.ts` | Pure functions, unit-tested |
| Data access + access resolution | `apps/api/src/modules/*/…service.ts`, `document-access.ts` | Services receive the DB handle |
| HTTP contracts | `apps/api/src/modules/*/…routes.ts` | Zod schemas → validation + OpenAPI |
| Content safety | `apps/api/src/lib/sanitize-html.ts` | Allowlist mirrors the editor's features |
| Drawing engine | `apps/web/src/drawing/` | SVG rendering and input handling, shared by canvas and document |
| Live editing, server | `apps/api/src/modules/collaboration/` | Connections and access, content guard, loading and storing |
| Live editing, browser | `apps/web/src/live/` | Connection, shared canvas and title, undo, presence |
| Canvas around the page | `apps/web/src/canvas/` | Viewport, page position, controls |
| Landing page | `apps/web/src/landing/` | Live pieces built on the drawing engine, page flow and diagrams |
| Drawings in the document | `apps/web/src/editor/drawing/` | TipTap block, moves to and from the canvas |
| Drawing contract | `apps/api/src/modules/canvas/drawing.schemas.ts` | Validates canvas scenes and drawing blocks |
| File import | `apps/api/src/modules/imports/` | marked (.md), mammoth (.docx), escaped text |
| Thumbnails | `apps/api/src/modules/documents/document-preview.ts`, `apps/web/src/documents/` | Start of a document, drawn by the browser |
| Team workspaces | `apps/api/src/modules/teams/`, `apps/web/src/pages/DocumentsPage.tsx` | Membership = edit access, resolved in the same query as owner/shares |

Details: [backend](./backend.md) · [frontend](./frontend.md) · [database](./database/database.md) · [testing](./testing.md).

## Known limitations

- **Live editing runs on one instance**, which keeps open documents in memory. Several instances would need Redis between them ([decision 25](./decisions.md#25-live-editing-with-yjs-on-the-same-server)).
- **"Saved" means the server has the change.** It reaches the database within 2 to 10 s; a normal restart stores everything first, a crash can lose those seconds for people who have already left.
- **Render free tier sleeps** after ~15 minutes idle; the first request can take about a minute. Neon also suspends an idle database and resumes it on the next query. The UI shows a retry message if the server does not answer.
- For the same shape, or the same drawing in the page, the last change wins. Phones show drawings read-only.
- Imported `.docx` files lose images and table layout (text is kept).
