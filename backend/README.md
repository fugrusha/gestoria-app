# Gestoria App — Backend (Phase 1)

FastAPI backend for personal/multi-tenant autónomo invoice, gasto, and
bienes-de-inversión management, plus computed Modelo 130/303 quarterly
totals. See `../ai-docs/` for the mission, tech stack, and roadmap this
scaffold follows.

## Setup

From the repo root, `make setup db migrate` does steps 1 to 4 below and
`make api` runs step 5 (`make help` lists every target; `make test` runs
step 6 together with the frontend tests). The manual steps:

1. Copy `.env.example` to `.env` and adjust if needed.
2. Start Postgres: `docker compose up -d`
3. Install dependencies: `pip install -e ".[dev]"`
4. Run migrations: `alembic upgrade head`
5. Run the API: `uvicorn app.main:app --reload`
6. Run tests: `pytest`

## Structure

- `app/models` — SQLAlchemy models (`User`, `LegalEntity`, `Income`,
  `Expense`, `Asset`)
- `app/schemas` — Pydantic request/response models
- `app/api/v1/endpoints` — route handlers, one module per resource, all
  nested under `/entities/{entity_id}/...`
- `app/api/deps.py` — auth and the `get_owned_entity` dependency, which is
  the single chokepoint enforcing multi-tenant data isolation: every
  entity-scoped route depends on it, and it 404s if the entity doesn't
  belong to the current user
- `app/services/reports.py` — Modelo 130 / 303 quarterly and Modelo 390 annual computation
- `app/core/categories.py` — the fixed, AEAT-aligned expense category list

## Known simplifications (Phase 1 scope)

- `services/reports.py` computes Modelo 130 cumulatively year-to-date (20%
  of net income after the 5% difficult-to-justify deduction capped at EUR
  2,000, minus YTD retenciones and the recomputed payments of earlier
  quarters), Modelo 303 by IVA rate with partial deductibility and separate
  exempt / non-subject / reverse-charge bases (plus the total soportado base,
  the full base of taxable expenses), and Modelo 390 as the sum of
  the four 303 quarters. Not modeled: the 130 low-income reduction, negative
  result carry-forward, and Ceuta/Melilla/La Palma rates. Earlier-quarter
  130 payments are recomputed from the ledger, not read from what was
  actually filed. Treat the output as a draft to check before filing, not a
  filed-and-forget number.
- An asset can point at the gasto that is its invoice (`Asset.expense_id`, one asset per
  gasto): the gasto counts in Modelo 303/390 like any other and Modelo 130 skips it in favour
  of the asset's amortization, so the price is deducted once. The cost follows the gasto's
  base. Only taxable, 100% deductible gastos outside `amortizaciones` qualify; IVA on a
  purchase over EUR 3,005.06 (a bien de inversión) is not split into casillas 30/31.
- Tenant isolation is enforced at the application layer (`get_owned_entity`),
  not via Postgres row-level security. Fine for Phase 1; RLS could be
  layered on later as defense-in-depth.
- Auth is a minimal email/password + JWT bearer flow — no password reset or
  email verification. Sufficient for an invite-only personal tool.
- Prior-quarter Modelo 130 payments are not stored; if you filed a figure
  that differs from the app's draft, later quarters will not match the form.
