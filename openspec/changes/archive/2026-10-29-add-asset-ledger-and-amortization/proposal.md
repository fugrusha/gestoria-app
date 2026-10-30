## Why

The Libro de Bienes de Inversión is the last of the three AEAT ledgers without a screen, and its data never reaches a tax figure: Modelo 130 is computed from incomes and expenses only, so the annual amortization a user records changes nothing. In estimación directa simplificada amortization is a deductible expense, so the quarterly pago fraccionado is currently overstated for anyone who owns an asset.

## What Changes

- Add an **assets screen** (Bienes de inversión) to the Angular app: list, filter, sort, create, edit and delete, built on the shared ledger pieces like gastos and ingresos, with a route and a main-navigation link.
- Add a per-asset **amortization method** — `monthly` (default), `quarterly` or `full_year` — chosen from a fixed list the backend owns. It decides only how much of the annual amount counts in the acquisition year; later years always count a quarter of it per quarter elapsed.
- Make **Modelo 130 include asset amortization** in `gastos_deducibles`, cumulative year-to-date like the rest of the form, capped so an asset's total amortization never exceeds its acquisition cost. The summary also reports the amortization as its own line so the figure can be checked.
- Show that line in the Modelo 130 view.
- Validate asset values in the backend (acquisition cost above zero, amortization not negative and not above cost), since they now drive a tax figure, and mirror the rules in the dialog.
- Modelo 303 and 390 are **not** affected (amortization carries no IVA).
- **BREAKING** (API, additive in practice): `AssetRead`/`AssetCreate`/`AssetUpdate` gain `amortization_method`, and `Modelo130Summary` gains `amortizaciones`. Nothing else consumes them yet.

## Capabilities

### New Capabilities
- `web-asset-ledger`: the assets screen — list with loading/error/empty/not-found states, filter and sort, create/edit with the amortization-method choice, delete after confirmation, exact-string money, entity scoping, and navigation.

### Modified Capabilities
- `ledger-entries`: an asset also records an amortization method (fixed choices, default monthly), and asset values are validated.
- `tax-reports`: Modelo 130 counts asset amortization as a deductible expense according to each asset's method, capped at acquisition cost, and reports it separately.
- `web-modelo-130-view`: the view shows the amortization line among the backend's figures.

## Impact

- Backend: `app/models/asset.py`, `app/schemas/asset.py`, `app/schemas/report.py`, `app/services/reports.py`, the assets endpoint, a new Alembic migration (enum column with a server default), a new enum module beside `app/core/categories.py`/`operations.py`, and tests for the methods, the cap, validation and cross-entity exclusion.
- Frontend: new `assets/` feature folder (data service, list, dialog), `core/labels.ts`, `app.routes.ts`, `app.html`, the Modelo 130 view, and a regenerated `src/app/api/schema.ts`.
- Not covered: disposals or sales, automated AEAT coefficient tables, a per-entity default method, and a year-by-year amortization schedule view. Deleting or editing an asset changes past quarters' figures, as editing any ledger row does.
- The proration rule (and whether quarterly 130 should include pro-rated amortization at all) should be confirmed against the Manual Práctico or the user's gestor before relying on the figures; the output remains a draft.
