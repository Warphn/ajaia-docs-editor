# CLAUDE.md

Guidance for Claude when working in this repository.

## Context

**Dofa** ("Do faster") is a document editor for product and engineering teams, maintained as a **portfolio project**. Visitors judge it by the live demo, the README and the code.

Optimize for **real-world execution, not perfection**: ship a working, well-scoped change first, then improve. When something is ambiguous, pick a reasonable assumption and record it in the docs.

Deployment: Render (app, service name `ajaia-docs`, do not rename) and Neon (database). A push to `main` deploys.

## Language

- The user communicates in **Portuguese**. Reply to the user in Portuguese.
- **Everything in the repository is in English**: code, identifiers, comments, commit messages, tests, documentation, diagrams, Swagger descriptions.

## Code Standards

- **Readability comes first.** Code must be easy for a human to read.
- Use descriptive names. Never use single-letter or cryptic names (`p`, `t`, `x`, `tmp`, `data2`). Loop indices included: prefer `userIndex` over `i` when it aids clarity.
- Keep functions small and single-purpose. Prefer clarity over cleverness.
- Comments explain *why*, not *what*. Do not comment obvious code.
- Handle errors explicitly; return meaningful error messages and HTTP status codes.

## Testing

- Write **unit tests** for all business logic (services, utilities, validators).
- Tests must be runnable with a single documented command.
- Test names describe the behavior being verified (e.g. `returns 404 when user does not exist`).
- Run the test suite before declaring any task complete.

## Backend API

- Every route must be documented with **Swagger / OpenAPI**: summary, request parameters/body, response schemas, and error responses.
- The Swagger UI must be reachable at a documented URL (e.g. `/docs`).
- **The `README.md` must explicitly state that the backend API is documented with Swagger** and give the exact URL to open it once the app is running.

## Database

- If a database is created, generate an **Entity-Relationship diagram in draw.io** saved as `docs/database/er-diagram.drawio.svg` (editable in draw.io and rendered natively by GitHub) and embed it in the database documentation.
- Keep the diagram in sync with the schema whenever the schema changes.

## Documentation

Documentation must be **concise, precise, and objective**. No filler.

Organize docs by module so design decisions are easy to look up:

```
README.md                  # Overview, setup, how to run, how to test
docs/
  architecture.md          # High-level design, stack choices, module overview
  decisions.md             # Decision log: decision, alternatives, tradeoff, reason
  database/
    database.md            # Schema, entities, relationships, indexes
    er-diagram.drawio.svg  # ER diagram
  backend.md               # API structure, routes summary, link to Swagger
  frontend.md              # (if applicable) structure, state, key components
  testing.md               # Test strategy and how to run
  ai-process.md            # How AI was used (see below)
```

Add or remove modules as the project requires. Each doc should state decisions **and the reasoning/tradeoffs** behind them.

## Showing the Process

`docs/ai-process.md` explains how the project is built with AI: the split of work, what was corrected and why, and how it was verified. Add an entry when something instructive happens; keep it honest and short.

## README

- `README.md` is the entry point: demo GIF, what it does, engineering highlights, how to run and test, a dedicated **API Documentation (Swagger)** section with the URL, and links to every doc in `docs/`.
- Everything must render on GitHub: relative links, images, Mermaid.
- Keep the demo GIF and screenshots in sync with the UI.

## Git

- Commit in **small, meaningful steps** with clear messages (Conventional Commits, e.g. `feat: add user registration endpoint`).
- Never commit secrets; provide a `.env.example` instead.
