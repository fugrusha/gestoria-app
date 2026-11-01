# Gestorito — Frontend

Angular SPA for the Gestoria backend (`../backend`). Standalone components,
signals, Signal Forms and Angular Material. Design rules, tokens and copy
guidelines are in [DESIGN.md](DESIGN.md).

## Setup

From the repo root, `make setup` installs the dependencies and `make web` runs
the app (`make api` starts the backend; `make help` lists every target). The
manual steps:

1. Install dependencies: `npm ci`
2. Start the backend (see `../backend/README.md`) on `http://localhost:8000`.
3. Run the app: `npm start` (serves on `http://localhost:4200`)

`npm start` uses `proxy.conf.json` to forward `/api` to the backend, so the
browser only ever talks to one origin and the backend needs no CORS
configuration. Production is expected to serve the SPA and the API from one
origin behind a reverse proxy for the same reason.

## Commands

- Build: `npm run build`
- Unit tests: `npm test` (Vitest; add `-- --watch=false` for a single run)
- Regenerate API types: `npm run gen:api`

## API types

`src/app/api/schema.ts` is generated from the backend's OpenAPI schema and
is committed, so `npm run build` and `npm test` work without a running
backend. Regenerate it whenever a backend request/response schema or enum
changes:

1. Start the backend on `http://localhost:8000`.
2. Run `npm run gen:api` and commit the updated `schema.ts`.

The generator (`openapi-typescript`, pinned in the script) runs through
`npx` rather than as a dependency, because it requires TypeScript 5 while
Angular requires TypeScript 6. It also exports the enum value lists
(`expenseCategoryValues`, `operationTypeValues`) used by the dropdowns.

The script passes `--default-non-nullable false` so request types treat
fields the backend defaults (IVA rate, regimes, ...) as optional. Response
types for those same fields then also come out optional; the API services
narrow them, since the backend always returns them.

Money values are decimal strings everywhere: the generated request types
allow `number | string`, but the app must always send strings.
