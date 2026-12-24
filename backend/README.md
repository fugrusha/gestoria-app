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
3. Install dependencies: `pip install --require-hashes --no-deps -r requirements.lock`, then `pip install -e ".[dev]"`
   (the first installs the pinned, hash-checked versions the production image also uses; the second adds the project,
   pytest and Ruff on top of them). The runtime `dependencies` in `pyproject.toml` are minimum versions only; after
   changing them, run `make lock`.
4. Run migrations: `alembic upgrade head`
5. Run the API: `uvicorn app.main:app --reload`
6. Run tests: `pytest`

## Expense currency migration and rollback

Revision `390acb047696` adds EUR-defaulted currency snapshots to expenses, leaving legacy euro
amounts and linked asset costs unchanged. Apply with `make migrate` from the repo root, before
deploying the matching frontend. No backfill or rate-provider call is needed.

The four nullable foreign fields hold a USD pre-tax service base (`Numeric(12,2)`), rate in USD
per EUR (`Numeric(18,8)`), observation date and `ecb`/`manual` source. They are required together
for USD and null for EUR. Foreign taxes, goods/customs and payments/FX differences are outside
this feature.

Prefer rolling back the frontend/entry flow while keeping the additive columns and
currency-aware backend. An older backend must not edit existing USD rows as free-form euro rows.
The schema downgrade locks expenses and refuses to drop snapshots while any non-EUR row exists.
Before a deliberate downgrade, back up the database and agree a data-preservation/conversion plan;
changing currencies or deleting rows merely to bypass the guard would lose accounting evidence.

Verify migrations on a **disposable Postgres database**, not SQLite or the development database.
From `backend/`, point `DATABASE_URL` at that database for each Alembic command:

1. Upgrade to `f7a3c5e19b28` and seed representative euro expenses and linked assets.
2. Upgrade to `head`, downgrade to `f7a3c5e19b28`, then upgrade to `head`; compare all original
   amounts/dates/link values after each step and confirm EUR/null defaults after upgrade.
3. Run `.venv/bin/alembic check`.
4. Add a complete USD snapshot, attempt downgrade and confirm refusal leaves the revision,
   snapshot, euro amounts and asset values intact.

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
- Auth uses verified Google ID tokens and a configured approved-email list to
  establish the local user, then issues the existing application JWT bearer
  token. Protected routes and local-user tenant isolation remain unchanged.
- Prior-quarter Modelo 130 payments are not stored; if you filed a figure
  that differs from the app's draft, later quarters will not match the form.

## Google sign-in deployment

Set `GOOGLE_CLIENT_ID` to the Google OAuth **web client ID** and
`GOOGLE_ALLOWED_EMAILS` to a JSON array of approved addresses, for example:

```dotenv
GOOGLE_CLIENT_ID=1234567890-example.apps.googleusercontent.com
GOOGLE_ALLOWED_EMAILS=["owner@example.com"]
```

The client ID is public; do not put a client secret or real credentials in
this file or commit approved production addresses. An unset/empty allowlist
fails closed and admits nobody. Configure the OAuth client's authorized
JavaScript origins for each exact deployment origin (including the local
development origin used by the browser).

Before deploying the auth migration, take a backup and verify that the target
database has **zero rows in `users`**. The migration deliberately refuses to
run otherwise: it neither deletes users nor links them by email. Do not bypass
that guard. Deploy the backend and matching frontend together because the
password endpoints are removed and the API's auth contract changes. Confirm
the client ID, allowlist, and authorized origin, migrate an empty target, then
smoke-test approved and rejected sign-in and two-user entity isolation.
Downgrade also refuses while user rows exist; explicitly handle accounts
before restoring an older application/schema. Existing app JWT behavior and
tenant ownership remain unchanged.
