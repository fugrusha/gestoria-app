# Design

## Context

See `proposal.md` for motivation and scope. Observed constraints that shape the approach:

- The backend is a JSON API under `/api/v1`. `/auth/login` is **form-encoded** (`OAuth2PasswordRequestForm`, with `username` carrying the email), returns `{access_token, token_type}`, and the token lasts 24 hours. `/auth/register` returns the created user, **not** a token. There is no refresh endpoint, no logout endpoint and no "current user" endpoint.
- Every entity-scoped route is `/entities/{entity_id}/...`; the backend answers 404 for another user's entity. Tenant isolation is enforced server-side, so the UI is not a security boundary.
- `app/main.py` has no CORS middleware, and backend changes are out of scope.
- Checked against `app.openapi()`: response money fields are `{"type":"string"}`; request money fields are `anyOf[number,string]`; `ExpenseCategory` and `OperationType` are present as enum schemas.
- No `frontend/` exists. The global Angular CLI is 16.1.4 and is not suitable for the installed Node.

## Goals / Non-Goals

**Goals:**
- A small, conventional Angular app whose structure can take incomes, assets and Modelo 303/390 later without rework (feature folders, shared shell and entity context).
- One place each for: attaching the token, handling 401, converting money to and from strings, and knowing the API's types.
- Requirements in the four `web-*` specs satisfied with the thinnest workable code.

**Non-Goals:**
- Visual design beyond stock Angular Material, theming, or i18n. UI copy is Spanish or English as the author prefers; no translation framework.
- Offline support, PWA, server-side rendering.
- Frontend deployment, containerisation or CI (deferred with the VPS work).
- A generated HTTP client, state-management library, or component library other than Material.

## Decisions

### D1. Layout: `frontend/` sibling of `backend/`, feature-folder structure
Standalone components throughout, lazy-loaded routes per feature (`auth`, `entities`, `expenses`, `reports`), and a `core/` for the interceptor, guards, token store and entity context. **Why:** mirrors the repo's backend/frontend split in `tech-stack.md` and keeps later ledgers additive. **Alternative:** monorepo tooling (Nx) — rejected as overhead for one app.

### D2. Scaffold with `npx @angular/cli@latest new`, pin the resulting version in `package.json`
The global CLI stays untouched. Use the scaffold's defaults (standalone, signals-friendly) rather than porting older NgModule patterns. The test runner is whatever the scaffold provides.

### D3. Types-only generation with `openapi-typescript`, committed
An npm script (`gen:api`) reads the running backend's `http://localhost:8000/openapi.json` and writes one file under `src/app/api/`. The file is committed so `ng build` and tests need no backend. Hand-written `HttpClient` services wrap the five resources used. **Alternatives:** hand-written interfaces (drift), a full generated Angular client (heavier output, conflicts with D5). Regeneration is a manual step to run after backend schema changes.

**Enums need runtime values.** A string-literal union cannot populate a dropdown. The generator must be run with its enum output option so `ExpenseCategory` and `OperationType` exist as iterable values; the first task confirms the exact flag for the installed version. If it cannot produce runtime values, the fallback is a small post-generation step that extracts the enum arrays from `openapi.json` into a sibling generated file. Either way there is no hand-maintained list (spec: category choices follow the backend).

**Outcome (task 2.1):** `openapi-typescript@7.13.0` with `--enum-values` keeps string-literal union types and additionally exports `expenseCategoryValues` and `operationTypeValues` arrays, so the fallback was not needed. The generator runs via `npx openapi-typescript@7.13.0` rather than as a devDependency: it declares a `typescript@^5` peer while Angular 22 requires TypeScript 6, and as a dev tool (not part of the app build) it can use its own copy.

**Defaults and optionality:** the generator is run with `--default-non-nullable false`. By default it treats every schema field that has a default as always present, which would make request types require `iva_rate`, `iva_regime` and the like even though the backend fills them in (the specs' "create with required fields only" scenarios). With the flag, request types are right. The cost is that response types for defaulted fields (for example `ExpenseRead.iva_rate`) also become optional, because the backend's response schema omits them from `required`; the services narrow those read types explicitly, since the backend always returns them.

### D4. Dev proxy, no CORS
`proxy.conf.json` forwards `/api` to `http://localhost:8000` with no path rewrite (the backend already prefixes `/api/v1`). The app calls the relative base `/api/v1`. In production the SPA and API are expected to share an origin behind the VPS reverse proxy, so CORS is never enabled. **Alternative:** add `CORSMiddleware` — rejected: backend change plus a cross-origin surface for financial data.

### D5. Money is a string at the API boundary and in forms
The service layer types request money fields as `string`, overriding the generated `number | string`. Forms hold the user's text; one shared helper normalises it (trim, comma → dot, validate against a decimal pattern with at most two fractional digits for amounts) before sending, and display uses the backend's returned strings formatted with `Intl.NumberFormat`/pipes **on the string-parsed value only for presentation**. No arithmetic on money in the browser. **Why:** the backend rounds with `ROUND_HALF_UP` to the cent; float math in the UI would undo that. Percentages (IVA rate, deductible percentage) follow the same rule with the backend's two-decimal precision.

### D6. Session: `localStorage` token, interceptor, no refresh
A `TokenStore` wraps `localStorage` (try/catch around access). A functional HTTP interceptor adds `Authorization: Bearer ...` to requests under `/api/v1` except `/auth/login` and `/auth/register`, and on a 401 from any other request clears the token and navigates to `/login`. A route guard sends token-less visitors to `/login`. Login posts `application/x-www-form-urlencoded`. Register calls `/auth/register` and then logs in with the same credentials (the register response has no token). Sign-out clears the token and the remembered entity. **Why `localStorage`:** survives reload, simplest with a bearer API; XSS exposure accepted for an invite-only tool with Angular's default escaping and no `innerHTML`/`bypassSecurityTrust*` use. **Alternatives:** in-memory (logs out on reload), httpOnly cookie (needs backend changes). With a 24-hour token and no refresh, an expiry simply surfaces as a 401 and a return to login.

### D7. Entity context as a root signal service
An `EntityContext` service loads `/entities` after sign-in and exposes `entities`, `selected` and `select()` as signals. The selected id is remembered in `localStorage`, validated against the freshly loaded list on every load (so a stale id or a previous account's id is dropped), and cleared on sign-out. When the list is empty the shell routes to the create-entity form; creating an entity (also reachable from the switcher) selects it. Entity-scoped screens derive their requests from `selected()`.

### D8. Entity-scoped data loading is cancel-on-change
Expense lists and report fetches are keyed by `(entity id, period)` and use `httpResource` (stable in the scaffolded Angular 22; it cancels the pending request when its inputs change and skips the request when the key is `undefined`) so a slow response for a previous selection can never overwrite a newer one. Each screen has distinct loading, error and empty states (spec: loading and failure are distinguishable from zero).

### D9. Material usage
`MatTable` for the list, `MatDialog` for create/edit and delete confirmation, `MatSelect` for enums, a native `type="date"` input inside a Material form field for dates (its value is already the `YYYY-MM-DD` string the backend's `date` expects, so no `Date` object, adapter or `null` enters the form model), `MatSnackBar` for transient errors.

### D10. Forms use Signal Forms
All forms (sign-in, register, create-entity, gasto) use Signal Forms (`form()` and `[formField]` from `@angular/forms/signals`, stable in Angular 22) with string-valued models and no `null`. A spike confirmed `[formField]` binds to `mat-select` (both directions) and to `matInput` as plain strings, so Material needs no wrapper. **Alternative:** Reactive Forms — rejected: it would be the legacy API in a new v22 codebase, and nothing in Material forces it. The money helper (D5) is exposed as a validator plus a normaliser over the string model value. Sorting/filtering of the list is client-side over the full list, since the API has no pagination and one autónomo's gastos are small. If the list grows past comfortable size, pagination is a backend change for a later proposal.

## Risks / Trade-offs

- **XSS can read the `localStorage` token** → Angular's default escaping, no unsafe HTML bindings, no third-party scripts; reconsider cookies if the app ever opens beyond invite-only.
- **Generated types go stale** (backend schemas are still moving) → committed file plus a documented `gen:api` step; a stale type shows up as a compile or runtime error against the real backend, and tasks include a check against the running API.
- **Generator may not emit runtime enums as expected** → D3 fallback; verified in the first task before building forms.
- **`number | string` request types invite accidental floats** → the service layer narrows to `string` and the shared helper is the only producer of money strings; a test asserts payloads carry strings.
- **Sign-in then entity load races** (guard passes before entities arrive) → shell waits for the entity list before rendering entity screens and shows the empty state only after a successful empty response.
- **Full-list loading** for gastos → acceptable for the current scale; recorded rather than solved.
- **Angular and Material major versions move fast** → pin versions at scaffold time; no reliance on APIs the scaffold marks experimental unless D8's resource fallback is taken.

## Migration Plan

Additive: a new directory and new docs. No data or backend migration. Rollback is deleting `frontend/` and reverting the doc edits. After the slice lands, update `AGENTS.md` (project description, frontend commands, architecture note on the proxy and generated types) and `ai-docs/roadmap.md` (Phase 1 status).

## Open Questions

- UI language (Spanish vs English labels) — deferrable; labels are isolated in templates and can be changed without altering the specs or structure.
