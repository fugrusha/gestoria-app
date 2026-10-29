# Proposal

## Why

The Phase 1 backend is complete and hardened, but the only way to use it is Swagger or scripts, so it cannot yet replace ContaSimple. A first Angular frontend turns the API into something usable, and building it as a thin end-to-end slice settles the cross-cutting decisions (auth handling, dev proxy, money handling, type generation) while they are still cheap to change.

## What Changes

- Add a new `frontend/` Angular SPA, a sibling of `backend/`, scaffolded with the current Angular CLI (the global CLI is 16.1.4 and is not used), using standalone components, signals and Angular Material.
- Sign-in and registration screens. The bearer JWT is kept in `localStorage` and attached by an HTTP interceptor; a 401 on any non-auth request clears the token and returns the user to login.
- A global legal-entity switcher in the app shell, plus a minimal create-entity form so a freshly registered account is not a dead end.
- Gastos (expenses): list, create, edit and delete for the selected entity, with category and operation-type dropdowns driven by the backend's enums.
- Modelo 130 view for the selected entity with a year/quarter selector built to be reused by the Modelo 303/390 screens later.
- TypeScript API types generated from the backend's `/openapi.json` with `openapi-typescript` (types only; `HttpClient` services are hand-written). The generated file is committed so the frontend builds without a running backend.
- Money values are strings end to end: request payloads send decimal strings and never `number`.
- Dev proxy (`proxy.conf.json`) forwarding `/api` to the backend on `:8000`. No CORS change; production is expected to serve SPA and API from one origin.

Out of scope: incomes and assets screens, Modelo 303/390 screens, deployment to the VPS, Telegram ingestion, the RAG assistant, and any backend change.

## Capabilities

### New Capabilities
- `web-auth-session`: signing in and registering from the browser, holding the session token, attaching it to API calls, and ending the session on rejection.
- `web-entity-context`: choosing which legal entity the app is working on, and creating a first entity from the UI.
- `web-expense-ledger`: listing, creating, editing and deleting gastos for the selected entity, including picklist inputs and exact money handling.
- `web-modelo-130-view`: viewing the Modelo 130 figures for a chosen year and quarter of the selected entity.

### Modified Capabilities
<!-- None. Backend behavior in ledger-entries and tax-reports is unchanged; the frontend only consumes it. -->

## Impact

- **New code**: `frontend/` (Angular app, `proxy.conf.json`, generated API types file, a script/npm task to regenerate it).
- **Backend**: no source changes. Depends on the existing `/api/v1/auth`, `/entities`, `/entities/{id}/expenses` and `/entities/{id}/reports/modelo-130` routes and on the shape of `/openapi.json`. Note that `/auth/login` is form-encoded (`username` carries the email), not JSON.
- **Docs**: `CLAUDE.md` and `ai-docs/roadmap.md` currently say no frontend exists; both need updating once the slice lands, with frontend commands added to `CLAUDE.md`.
- **Tooling**: requires Node and a current Angular CLI via `npx`; adds `openapi-typescript` and Angular Material as dependencies.
- **Security**: the `localStorage` token is readable by any XSS; accepted for an invite-only tool with Angular's default template escaping. Tenant isolation remains enforced server-side by `get_owned_entity`; the UI never relies on hiding entities.
