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
    canvas/         canvas scene per document (load/save) and the drawing schema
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
| GET | `/api/documents/:id` | any access | Document + caller's `access` + `version` |
| PATCH | `/api/documents/:id` | owner, editor | Rename and/or save content; requires current `version` |
| DELETE | `/api/documents/:id` | owner | Delete (cascades shares) |
| GET | `/api/documents/:id/shares` | any access | People with access |
| POST | `/api/documents/:id/shares` | owner | Share by email with `viewer`/`editor` (upsert) |
| DELETE | `/api/documents/:id/shares/:userId` | owner | Revoke |
| GET | `/api/documents/:id/canvas` | any access | Canvas around the page (`null` until used), possibly in the old format |
| PUT | `/api/documents/:id/canvas` | owner, editor | Replace the scene, format `version: 2` only (≤ 5 MB). `baseRevision` must match the stored scene, otherwise 409 |
| GET | `/api/templates` | signed in | Template catalog (id, name, description, audience) |
| GET | `/api/teams` | signed in | Teams I belong to, with members |
| POST | `/api/teams` | signed in | Create a team (creator becomes its first member) |
| POST | `/api/teams/:id/members` | team member | Add a member by email |
| GET | `/api/teams/:id/documents` | team member | The team's documents (members can edit all of them) |
| GET | `/api/demo` | anyone | Public demo settings (hours between restores, `null` when off) |
| GET | `/api/health` | anyone | Health check (used by Render) |

## Drawings

[`drawing.schemas.ts`](../apps/api/src/modules/canvas/drawing.schemas.ts) is one strict Zod schema for drawing elements, used by the canvas scene and by drawing blocks inside documents. Unknown fields, unknown colors, remote images and out-of-range numbers are refused (≤ 5,000 elements per drawing or scene), because drawings render in other users' browsers.

- A scene is `{ version: 2, elements, pagePosition }`.
- `GET` also returns scenes saved before version 2, as stored. The web app converts them and writes version 2 on the first edit; `PUT` accepts only version 2. Converting in the browser avoids a data migration and keeps one converter.
- [`fixtures/drawing-elements.json`](../fixtures/drawing-elements.json) is one example checked by the tests of both apps, so the schema and the web types cannot drift apart unnoticed.

## Error contract

Every error is JSON `{ "error": "<CODE>", "message": "<human readable>" }`.

| Status | When |
|---|---|
| 400 `VALIDATION_ERROR` / `BAD_REQUEST` | Schema validation, empty file, corrupt .docx, sharing with yourself |
| 400 `INVALID_DRAWING` | A document with a drawing block that fails the drawing schema |
| 401 `UNAUTHORIZED` | No/invalid session, wrong credentials (same message for unknown email and wrong password) |
| 403 `FORBIDDEN` | Viewer editing; non-owner deleting or managing shares |
| 404 `NOT_FOUND` | Missing document **or no access to it** (private ids never leak); unknown share recipient |
| 409 `CONFLICT` | `version` is stale: someone saved in between |
| 413 `FILE_TOO_LARGE` / 415 `UNSUPPORTED_MEDIA_TYPE` | Import limits |
| 500 `INTERNAL_ERROR` | Unexpected; logged server-side, generic message to the client |

## Security notes

- **Stored XSS:** content (editor saves and imports) passes an allowlist sanitizer before storage ([`sanitize-html.ts`](../apps/api/src/lib/sanitize-html.ts)); links get `rel="noopener noreferrer nofollow"`. Images are only accepted as `data:image/(png|jpeg|gif|webp|svg+xml)` URIs: no remote URLs (no tracking pixels), and SVG inside `<img>` cannot run scripts. `<span style>` is allowed only with a `font-family` made of font names (no `url()`, no `;`), `<code>` keeps only `language-*` classes (code-block language), `<del>`/`<strike>` become `<s>`. Drawing blocks (`data-type="drawing"`) are validated and an invalid one refuses the whole save: stripping it would silently delete someone's drawing. `data-drawing-id` is still accepted on images, for pictures of older drawings.
- **Payload limits:** document saves up to 10 MB (embedded images and drawings), canvas saves up to 5 MB, imports 5 MB. The canvas column is excluded from document queries so text autosaves never load it.
- **Sessions:** JWT signed with `JWT_SECRET` (required in production), httpOnly, `SameSite=Lax`, `Secure` in production, 7-day expiry.
- **Passwords:** bcrypt hashes; demo password is public by design.
- Out of scope: rate limiting, CSRF tokens beyond SameSite, password reset.
