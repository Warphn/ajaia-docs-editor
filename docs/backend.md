# Backend

Node.js + [Fastify 5](https://fastify.dev) + TypeScript, in [`apps/api`](../apps/api).

**API documentation: Swagger UI at [`/api/docs`](http://localhost:3000/api/docs)** (raw OpenAPI JSON at `/api/docs/json`). Every route declares its body, params, responses and error responses with Zod; the same schemas validate requests and generate the OpenAPI document, so docs cannot drift from behavior.

## Structure

```
apps/api/src
  app.ts            buildApp(): plugins, routes, error handler, SPA hosting (used by server and tests)
  server.ts         process entry: config → DB connect + migrate → seed → listen
  config.ts         environment variables
  db/               schema, connection (Postgres or PGlite), seed, demo reset
  lib/              cross-cutting: access-control, sanitize-html, authentication, errors
  modules/
    auth/           login, logout, me
    documents/      CRUD + document-access (single query for document + caller's access)
    shares/         list, grant/change role, revoke
    teams/          project teams: list, create, add member, team documents; membership check
    imports/        file → HTML converters + multipart route
    templates/      template catalog (in code) + list route
    collaboration/  live editing: WebSocket route, connections and access, content guard, storage
    canvas/         schemas of the canvas scene and of drawings
    demo/           public demo settings for the sign-in page
    users/          public user schema, email normalization
```

Each module has `*.routes.ts` (HTTP + schemas, thin) and `*.service.ts` (business rules, takes the `Database` as a dependency). Services are plain factory functions, which keeps them easy to test and avoids a DI framework.

## Routes

All routes except login/logout/demo/health require the session cookie.

| Method | Path | Who | Description |
|---|---|---|---|
| POST | `/api/auth/login` | anyone | Email + password → sets `dofa_session` httpOnly cookie |
| POST | `/api/auth/logout` | anyone | Clears the cookie |
| GET | `/api/auth/me` | signed in | Current user |
| GET | `/api/documents` | signed in | `{ owned, sharedWithMe }` |
| POST | `/api/documents` | signed in | Create (optional `title`, `templateId`, `teamId`) |
| POST | `/api/documents/import` | signed in | Multipart `file` (.txt/.md/.docx ≤ 5 MB) → new document; optional `?teamId=` |
| GET | `/api/documents/:id` | any access | Document as last stored + caller's `access` |
| GET | `/api/documents/:id/preview` | any access | Start of the text and drawings near the first page, for thumbnails (≤ 20 000 + 60 000 characters) |
| DELETE | `/api/documents/:id` | owner | Delete (cascades shares) |
| GET | `/api/documents/:id/shares` | any access | People with access |
| POST | `/api/documents/:id/shares` | owner | Share by email with `viewer`/`editor` (upsert) |
| DELETE | `/api/documents/:id/shares/:userId` | owner | Revoke |
| GET | `/api/collaboration` | any access | Live editing (WebSocket): text, title and drawings. Viewers only receive |
| GET | `/api/templates` | signed in | Template catalog (id, name, description, audience, content) |
| GET | `/api/teams` | signed in | Teams I belong to, with members |
| POST | `/api/teams` | signed in | Create a team (creator becomes its first member) |
| POST | `/api/teams/:id/members` | team member | Add a member by email |
| GET | `/api/teams/:id/documents` | team member | The team's documents (members can edit all of them) |
| GET | `/api/demo` | anyone | Public demo settings (hours between restores, `null` when off) |
| GET | `/api/health` | anyone | Health check (used by Render) |

## Live editing

[`modules/collaboration/`](../apps/api/src/modules/collaboration) runs [Hocuspocus](https://tiptap.dev/docs/hocuspocus), the server side of the Yjs protocol, inside the same Fastify process ([decision 25](./decisions.md#25-live-editing-with-yjs-on-the-same-server)). Title, text and drawings change only here.

- **Access** ([`collaboration.service.ts`](../apps/api/src/modules/collaboration/collaboration.service.ts)): the session cookie identifies the person and the usual access rule decides. Viewers connect read-only. When a share changes, a document is deleted or the demo is reset, the server ends that access at once: nothing more is accepted or sent, and the browser asks again and is checked from scratch. The socket itself stays open, because Render's proxy takes about 20 s to pass on that one was closed. A connection also ends with its session.
- **Same site only:** browsers send cookies with WebSockets opened by any page, so an `Origin` from another host gets 403.
- **Presence:** the server fills in each person's name and color. A browser cannot appear as someone else, nor speak for another tab.
- **Content guard** ([`content-guard.ts`](../apps/api/src/modules/collaboration/content-guard.ts)): live changes reach other browsers directly, so they cannot wait for the sanitizer. Whatever the editor could not have produced (unknown nodes, invalid drawings, remote images, CSS in a font name) is removed in the same step, before it is passed on. Only what changed is checked.
- **Storage** ([`live-document-store.ts`](../apps/api/src/modules/collaboration/live-document-store.ts)): stored 2 s after the last change and at least every 10 s, and before a normal shutdown. If another instance stored the document meanwhile, as happens during a deploy, both versions are merged.
- **First opening:** a document that only has HTML is converted and stored before anyone receives it. Two separate conversions would later merge into duplicated text.
- **One place per shape** ([`resolve-duplicates.ts`](../apps/api/src/modules/collaboration/resolve-duplicates.ts)): two people moving the same shape at once would leave it in both places; the first in the document is kept.
- [`fixtures/live-document.json`](../fixtures/live-document.json) is one document with every kind of content, read by the tests of both apps, so the two editor schemas cannot drift apart unnoticed.

## Drawings

[`drawing.schemas.ts`](../apps/api/src/modules/canvas/drawing.schemas.ts) is one strict Zod schema for drawing elements, used for the canvas and for drawing blocks inside documents. Unknown fields, unknown colors, remote images and out-of-range numbers are refused, because drawings render in other users' browsers.

- Canvases saved before version 2 are handed to the browser as stored; the web app converts them when the document opens. One converter, and no data migration.
- [`fixtures/drawing-elements.json`](../fixtures/drawing-elements.json) is one example checked by the tests of both apps.

## Error contract

Every error is JSON `{ "error": "<CODE>", "message": "<human readable>" }`.

| Status | When |
|---|---|
| 400 `VALIDATION_ERROR` / `BAD_REQUEST` | Schema validation, empty file, corrupt .docx, sharing with yourself |
| 401 `UNAUTHORIZED` | No/invalid session, wrong credentials (same message for unknown email and wrong password) |
| 403 `FORBIDDEN` | Non-owner deleting or managing shares; live editing opened from another site |
| 404 `NOT_FOUND` | Missing document **or no access to it** (private ids never leak); unknown share recipient |
| 413 `FILE_TOO_LARGE` / 415 `UNSUPPORTED_MEDIA_TYPE` | Import limits |
| 426 `UPGRADE_REQUIRED` | `/api/collaboration` requested without a WebSocket |
| 500 `INTERNAL_ERROR` | Unexpected; logged server-side, generic message to the client |

## Security notes

- **Stored XSS:** stored HTML (imports, and the readable copy of live documents) passes an allowlist sanitizer ([`sanitize-html.ts`](../apps/api/src/lib/sanitize-html.ts)); links get `rel="noopener noreferrer nofollow"`. Images are only accepted as `data:image/(png|jpeg|gif|webp|svg+xml)` URIs: no remote URLs (no tracking pixels), and SVG inside `<img>` cannot run scripts. `<span style>` is allowed only with a `font-family` made of font names (no `url()`, no `;`), `<code>` keeps only `language-*` classes (code-block language), `<del>`/`<strike>` become `<s>`. Live changes pass the content guard described above. `data-drawing-id` is still accepted on images, for pictures of older drawings.
- **Payload limits:** 10 MB per live message (a whole document edited offline, with its images) and 5 MB per import. The live state and the canvas are excluded from document queries, so lists stay light.
- **Sessions:** JWT signed with `JWT_SECRET` (required in production), httpOnly, `SameSite=Lax`, `Secure` in production, 7-day expiry.
- **Passwords:** bcrypt hashes; demo password is public by design.
- Out of scope: rate limiting, CSRF tokens beyond SameSite, password reset.
