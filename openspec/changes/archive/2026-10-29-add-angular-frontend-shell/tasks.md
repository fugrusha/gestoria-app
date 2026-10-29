# Tasks

UI labels assume English with Spanish tax terms kept as-is (Gastos, NIF, Modelo 130, base, cuota); revisit freely, no spec depends on it.

## 1. Scaffold and tooling

- [x] 1.1 Scaffold `frontend/` with `npx @angular/cli@latest new` (standalone, routing, SCSS, no SSR); verify `npm run build` and `npm test` pass on the untouched scaffold and the Angular/CLI versions are pinned in `package.json`
- [x] 1.2 Add Angular Material with a stock theme and set up the app shell (toolbar, router outlet); verify `ng serve` renders a Material toolbar
- [x] 1.3 Add `proxy.conf.json` forwarding `/api` to `http://localhost:8000` (no rewrite) and wire it into `npm start`; verify with the backend running (`uvicorn app.main:app` from `backend/`) that `curl localhost:4200/api/v1/entities` returns 401 from the backend
- [x] 1.4 Add `frontend/` build output and `node_modules` to `.gitignore` if the scaffold's does not already cover them; verify `git status` shows no build artifacts after a build

## 2. Generated API types

- [x] 2.1 Add `openapi-typescript` and a `gen:api` npm script reading `http://localhost:8000/openapi.json` into one file under `src/app/api/`; confirm which enum option of the installed version emits **runtime** values for `ExpenseCategory` and `OperationType`, and verify a throwaway import can iterate both
- [x] 2.2 If the generator cannot emit iterable enums, add the post-generation step from design D3 that extracts them from `openapi.json`; verify both enum lists equal the values in `backend/app/core/categories.py` and `operations.py`. Skip this task if 2.1 succeeded — skipped: 2.1 succeeded (`--enum-values`); both lists verified equal to the backend enums
- [x] 2.3 Commit the generated file and verify `npm run build` succeeds with the backend stopped (file kept tracked and un-ignored; the git commit itself is left to the user)
- [x] 2.4 Document `gen:api` (when to run it, that the backend must be up) in `frontend/README.md`; verify the documented commands work as written from a clean checkout

## 3. Money helper

- [x] 3.1 Implement the shared money/percentage helper (trim, comma to dot, decimal-pattern validation with at most two fractional digits, string output; no arithmetic) with unit tests for `"1234.50"`, `"1234,5"`, `" 0.1 "`, `"abc"`, `"1.234"` and empty input; verify tests pass
- [x] 3.2 Add a display pipe that formats a backend money string for presentation without converting it for arithmetic; verify unit tests show `"1234.50"` renders with two decimals and that `"0.10"` and `"0.20"` render unchanged

## 4. Session

- [x] 4.1 Implement `TokenStore` (guarded `localStorage` access) and the functional HTTP interceptor (attach bearer under `/api/v1` except `/auth/login` and `/auth/register`; on 401 from any other call clear the token and navigate to `/login`); verify unit tests cover attach, skip on auth routes, 401 redirect, and no redirect when the login call itself returns 401
- [x] 4.2 Implement `AuthService` (form-encoded login, register-then-login, sign-out clears token and remembered entity) and the auth guard; verify unit tests assert the login request body is `application/x-www-form-urlencoded` with `username` and `password`, and that unauthenticated navigation to a protected route lands on `/login`
- [x] 4.3 Build the login and register screens with error display (wrong credentials, email already registered); verify by hand against the running backend: register a new account, land signed in, reload and stay signed in, sign out, wrong password shows the error without a redirect loop
- [x] 4.4 Verify expiry handling by hand: replace the stored token with an invalid one, load a protected screen, and confirm you are returned to `/login` with the token cleared

## 5. Entity context

- [x] 5.1 Implement `EntityContext` (load `/entities`, `selected`, `select()`, persisted id validated against the loaded list, cleared on sign-out) with unit tests for: reload keeps selection, stale id dropped, other account's id dropped, empty list; verify tests pass
- [x] 5.2 Build the entity switcher in the shell and the create-entity form (name and NIF required, other fields optional with backend defaults, backend rejection shown), reachable as the empty state and from the switcher; verify by hand that a fresh account is steered to the form, creating an entity selects it, and creating a second one adds it to the switcher
- [x] 5.3 Gate entity screens on a loaded entity list so the empty state appears only after a successful empty response; verify with a component test that no entity-screen request is issued before the list resolves

## 6. Gastos

- [x] 6.1 Implement the expenses service (list, create, update, delete under `/entities/{id}/expenses`, money fields typed `string`) with HTTP tests asserting request URLs and that `base_amount`, `iva_rate` and `deductible_percentage` are sent as JSON strings; verify tests pass
- [x] 6.2 Build the gastos list (`MatTable`: date, provider, category, base, IVA, total; client-side sort and filter; loading, error and empty states; cancel-on-entity-change so a slow earlier response never replaces a newer one); verify component tests for each state and for the stale-response case
- [x] 6.3 Build the create/edit dialog (category and operation type from the generated enums, date picker serialised as `YYYY-MM-DD`, required-field and amount validation, input preserved on a 422, edit pre-filled) and the delete confirmation; verify component tests for required fields, comma input, and cancel leaving data unchanged
- [x] 6.4 Verify end to end by hand against the running backend: create a gasto with defaults and one with IVA 10 and deductible 50, edit its base, delete it, and check that amounts shown match the API response exactly; also switch entities and confirm the list changes

## 7. Modelo 130

- [x] 7.1 Implement the reports service for `GET /entities/{id}/reports/modelo-130?year=&quarter=` and the reusable year/quarter selector (defaults to the current year and quarter); verify unit tests for the query string and defaults
- [x] 7.2 Build the Modelo 130 view showing the nine figures in AEAT order with labels, the cumulative-through-quarter note, the draft note, and loading, error-with-retry and no-zeros-while-loading states; verify component tests that every figure is rendered verbatim from a fixture, that nothing is computed client-side, and that changing the period or entity never shows a previous period's figures under the new label
- [x] 7.3 Cross-check by hand: enter a known income and gastos set via the API or UI, open Modelo 130 for Q1 and Q2, and compare with the backend's own `backend/tests/test_modelo_130.py` expectations (for example the 171.00 / 21.00 and 342.00 / 21.00 cases); verify the screen matches the raw API JSON

## 8. Integration and docs

- [x] 8.1 Add a navigation shell linking Gastos and Modelo 130 with guarded routes, and verify a full manual pass: register, create entity, add gastos, view Modelo 130, switch entity, reload, sign out
- [x] 8.2 Update `CLAUDE.md` (project description, frontend commands, proxy and generated-types notes in Architecture) and `ai-docs/roadmap.md` (Phase 1 status: frontend slice done, remaining screens listed); verify the documented commands run as written
- [x] 8.3 Run `openspec validate add-angular-frontend-shell --strict` and the full frontend test suite plus `backend` `pytest`; verify all pass and no backend source files changed (`git diff --stat -- backend/app`)

## Workflow follow-up

- Archive the change after review, then confirm the four `web-*` capabilities appear in `openspec list --specs`.
