# Gestoria App — Backend (Phase 1)

FastAPI backend for personal/multi-tenant autónomo invoice, gasto, and
bienes-de-inversión management, plus computed Modelo 130/303 quarterly
totals. See `../ai-docs/` for the mission, tech stack, and roadmap this
scaffold follows.

## Setup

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
- `app/services/reports.py` — Modelo 130 / Modelo 303 quarterly computation
- `app/core/categories.py` — the fixed, AEAT-aligned expense category list

## Known simplifications (Phase 1 scope)

- `services/reports.py` implements a simplified Modelo 130 pago fraccionado
  (20% of rendimiento neto, minus retenciones soportadas) and Modelo 303
  (IVA repercutido − IVA soportado) calculation. This covers the common
  case for a single-activity professional autónomo but hasn't been
  verified against every edge case — treat the output as a draft to check
  before filing, not a filed-and-forget number.
- Tenant isolation is enforced at the application layer (`get_owned_entity`),
  not via Postgres row-level security. Fine for Phase 1; RLS could be
  layered on later as defense-in-depth.
- Auth is a minimal email/password + JWT bearer flow — no password reset or
  email verification. Sufficient for an invite-only personal tool.
- No Modelo 390 (annual IVA summary) endpoint yet — it's largely a rollup
  of the four Modelo 303 quarters, left for when quarterly data exists.
