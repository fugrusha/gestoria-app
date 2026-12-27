# AGENTS.md

## Project

Gestoria App replaces ContaSimple for managing a Spanish autónomo's accounting
(invoices, gastos, AEAT quarterly/annual filing prep). It's an invite-only
personal tool, not a public product — per-user and per-legal-entity data
isolation is a hard requirement, not a nice-to-have. Full context (problem,
users, non-goals, learning goals) is in `ai-docs/mission.md`; stack rationale
in `ai-docs/tech-stack.md`; phased plan and current status in
`ai-docs/roadmap.md`.

The Phase 1 FastAPI backend (`backend/`) and a first slice of the Angular
frontend (`frontend/`: sign-in, legal-entity switcher and settings, gastos, ingresos,
bienes, contactos, cuentas bancarias, Modelo 130/303/349/390, libro registro export and import) exist so far. The LangChain/Claude RAG assistant
and the Telegram ingestion bot described in the tech stack and roadmap docs
are later phases — don't assume their code exists.

## Where things are

Read the `AGENTS.md` of the folder before changing code in it: it holds the domain rules and gotchas the
code does not confess.

- `backend/AGENTS.md` — FastAPI, SQLAlchemy, Alembic: tenancy chokepoint, the Modelo reports, the ledgers, invoice PDF, libro registro export and import, ECB rates
- `frontend/AGENTS.md` — Angular SPA: ledger screens and forms, i18n, report views, testing gotchas; visual rules are in `frontend/DESIGN.md`
- `ai-docs/` — research notes on what is and isn't verified against AEAT (`casilla-research.md`, `modelo-349-research.md`, `libro-registro-research.md`, `invoice-legal-research.md`, `asset-iva-research.md`, `foreign-currency-research.md`)
- `deploy/` — production packaging (Dockerfile, Caddyfile, Compose); the runbook, launch gates and release procedure are `ai-docs/first-deployment-guide.md`. Never put a database in the app stack (`deploy/compose.yaml`); the optional self-hosted one is its own Compose project in `deploy/db/`. Keep `deploy/.env`, `deploy/api.env` and `deploy/db/db.env` untracked
- `openspec/` — one folder per change (`proposal`, `design`, `tasks`): active changes in `openspec/changes/<name>/`, finished ones in `openspec/changes/archive/<YYYY-MM-DD>-<name>/`, current specs in `openspec/specs/`. The `AGENTS.md` files cite every change as `openspec/changes/<name>/`; if that folder is missing, look in the archive

When a change alters behaviour that the code does not state on its own, record it in the `AGENTS.md` of the folder that owns it.

For a cross-stack OpenSpec implementation, use `/feature-apply <change>`:
it stages backend work, generated API types, frontend work, independent review
and integration checks. The generated `/openspec-apply-change` remains available for the
ordinary single-agent workflow. Neither command changes the feature spec.
When planning a new cross-stack change, prefer a few verifiable handoff
milestones with detailed acceptance criteria over many tiny task checkboxes.

## Commands

Run from the repo root; `make help` lists every target.

- First run: `make setup db migrate` (venv from `PYTHON ?= python3.12`, `.env`
  from `.env.example`, both sets of dependencies, Postgres, migrations), then
  `make api` (migrates, then uvicorn on `:8000`) and `make web` (`ng serve` on
  `:4200`) in two terminals
- Tests: `make test` (backend then frontend), `make test-backend ARGS="..."`
  (extra pytest arguments), `make test-frontend`. No Docker or running server
  needed
- Linters: `make lint` (backend then frontend), `make lint-backend`,
  `make lint-frontend`. They only report, never rewrite files
- `make clean-deps` removes `backend/.venv` and `frontend/node_modules`

Never prefix commands with `cd`. Use paths relative to the repo root (e.g.
`frontend/src/...`). A `cd` followed by relative paths cannot be checked against
`permissions.blockReadsOutsideWorkingDirectories`, so it triggers a permission prompt;
a `PreToolUse` hook (`.claude/hooks/block-cd.sh`) rejects it. To read a file use the
Read tool, not `cat`/`sed`/`head`; for git on a subfolder use `git -C <path>`. The two folders' own commands (Alembic, `npm run gen:api`) are in their `AGENTS.md`.

A Playwright MCP server (`.mcp.json`, version pinned) lets an agent drive the running app in a
real browser to check layout, which the jsdom tests cannot. It needs `make db`, `make api` and
`make web` running and a registered user; the recipe (widths, colour schemes, languages) is in
`frontend/DESIGN.md`, "Checking the UI in a browser". It does not replace `make test`.

## Architecture across both folders

**Multi-tenant shape**: `User` → owns many `LegalEntity` → each entity owns
its `Income`, `Expense`, `Asset` rows (the three AEAT ledgers: Libro de
Ingresos, Libro de Gastos, Libro de Bienes de Inversión). Every entity-scoped
route is nested under `/entities/{entity_id}/...` and depends on
`get_owned_entity` (`backend/app/api/deps.py`) — the single chokepoint for tenant
isolation. It 404s (not 403) when the entity doesn't belong to the current
user, so a caller can't even confirm another tenant's entity exists.
Isolation is enforced at this application layer, not via Postgres RLS. The UI hides nothing it relies on.

**Same origin, no CORS**: the browser only talks to its own origin.
`frontend/proxy.conf.json` forwards `/api` to the backend in dev, and production is
expected to serve SPA and API from one origin behind a reverse proxy — so the
backend deliberately has no CORS middleware. Don't add one to make a dev
setup work.

**Generated API types**: `frontend/src/app/api/schema.ts` comes from the backend's
`/openapi.json` via `npm --prefix frontend run gen:api` (from the repo root, backend running) and is committed, so builds don't need
a running backend. Regenerate and commit it whenever a backend request/response schema or enum changes. It also exports the enum value lists
(`expenseCategoryValues`, `incomeCategoryValues`, `operationTypeValues`) the dropdowns use — there are
no hand-maintained copies of the backend's categories. The generator runs via
`npx` (it needs TypeScript 5; Angular needs 6) with `--default-non-nullable
false`, which makes defaulted request fields optional but also makes the same
fields optional in response types; the services narrow those.

**Money is a string end to end**: the backend returns amounts as decimal
strings and rounds to the cent itself, so the UI never does arithmetic on
money and always sends strings (the generated request types allow
`number | string` — don't use `number`).
How the frontend types, shows and orders amounts is in `frontend/AGENTS.md`.
