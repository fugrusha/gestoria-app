# Design

## Context

See `proposal.md` for motivation and scope, and `specs/` for behavior. State of the code this builds on:

- The backend `Asset` model, schemas and CRUD endpoints exist and are tested (`models/asset.py`, `schemas/asset.py`, `endpoints/assets.py`). Nothing validates values, and nothing outside the endpoint reads assets: `services/reports.py` loads only incomes and expenses through `_load_period`.
- `compute_modelo_130` is cumulative: it calls `_modelo_130_year_to_date` for each earlier quarter to recompute the amounts to pay, then for the requested one. Every call loads entries dated `[1 January, end of quarter)`.
- Fixed choices are `StrEnum`s in `app/core/` (`operations.py`, `categories.py`) stored with `Enum(..., native_enum=False, length=N)`. SQLAlchemy stores the member **names** (`'TAXABLE'`), as the initial migration shows. The API exposes the values (`taxable`).
- The frontend generates `src/app/api/schema.ts` from `/openapi.json`, including enum value lists (`operationTypeValues`) the dropdowns use; `core/labels.ts` keys display labels by the generated enum type (`Record<OperationType, string>`), so a new backend value fails compilation until it is labelled.
- Ledger screens are config over `LedgerTable` and `CrudData`; the dialogs are deliberately not abstracted (see `openspec/specs/web-income-ledger`).
- The `AMORTIZACIONES` value already exists in the expense category picklist, mirroring ContaSimple.

## Goals / Non-Goals

**Goals:**
- Asset amortization reaches Modelo 130 with exact `Decimal` arithmetic, computed in one place, testable without a database.
- The per-asset method is a fixed, backend-owned list; adding a fourth method later means one function and one label.
- The assets screen costs one incomes-sized slice of frontend code and no new shared abstraction.

**Non-Goals:**
- Disposals, sales, partial-year ends, AEAT coefficient tables, a per-entity default method, a year-by-year schedule endpoint or view.
- Any change to Modelo 303/390.
- Reconciling amortization already entered as expenses (see Risks).

## Decisions

### D1. The method is an enum column, defaulting to monthly
`AmortizationMethod` (`monthly`, `quarterly`, `full_year`) is a `StrEnum` in `app/core/amortization.py`, beside `operations.py`. `Asset.amortization_method` uses `Enum(AmortizationMethod, native_enum=False, length=20)` with Python-side `default=MONTHLY` **and** `server_default="MONTHLY"` (the stored name). The server default is what lets the migration add a `NOT NULL` column to a table that may already have rows, and what keeps `alembic check` clean against the model. `AssetCreate` makes the field optional with default monthly; `AssetUpdate` accepts it as an optional patch field (`null` is not a valid value); `AssetRead` always returns it. **Alternative:** a free-text or nullable column with the default applied at read time; rejected because the project's rule is fixed enums, and a NOT NULL column keeps reports free of `None` branches.

### D2. Amortization is a pure function in its own service module
`app/services/amortization.py` exposes one function: given an asset's acquisition date, cost, annual amount and method, plus a year and quarter, return the year-to-date amortization as a `Decimal` rounded half-up to the cent. It touches no session and no model instance, so tests are plain table-driven cases, and `reports.py` stays a thin aggregator. It works with exact fractions:

```
q0, m0, y0 = acquisition quarter, month, year          (Y, Q = requested period)

fraction_this_year(Y, Q):
    Y <  y0                      -> 0
    Y == y0 and Q < q0           -> 0
    Y == y0, monthly             -> (3Q - m0 + 1) / 12
    Y == y0, quarterly           -> (Q - q0 + 1) / 4
    Y == y0, full_year           -> 1
    Y >  y0                      -> Q / 4

prior_years = 0                       if Y <= y0
            = fraction(y0, Q=4) + (Y - y0 - 1)   if Y > y0      (whole years, closed form)

amount = min(annual * fraction_this_year, max(cost - annual * prior_years, 0))
```

`fractions.Fraction` carries the arithmetic so nothing is rounded until the single `money()` call per asset; no loop over years is needed, so an asset acquired decades ago costs the same as a new one. The cap is applied to the current year's amount against what earlier years used up, which makes the year-to-date figure monotonic within a year and zero once the cost is exhausted. A zero `annual` returns zero before any division. **Why `full_year` is zero before the acquisition quarter:** a report period that ends before an asset existed must not deduct it; "full year" means the whole annual amount from the quarter of acquisition on. **Alternative considered:** iterate quarter by quarter from acquisition, summing; rejected as slower, harder to read, and no easier to test.

### D3. Reports add the amortization to the gastos
`_modelo_130_year_to_date` loads the entity's assets with `acquisition_date < end` (the same half-open convention as `_load_period`), sums each asset's amortization for `(year, quarter)`, and adds it to `gastos_deducibles`. Because the earlier-quarter recomputation already goes through this function, earlier payments include amortization with no extra code. Assets are fetched once per call (up to five calls for Q4); that is the same shape as the existing income/expense queries and not worth caching. `Modelo130Summary` gains `amortizaciones` (the amortization part of `gastos_deducibles`); `gastos_deducibles` stays the total, so the form's casilla for gastos keeps its meaning and `rendimiento_neto` needs no change. Modelo 303/390 read neither assets nor this function.

### D4. Validation: Pydantic where it can, the endpoint where it needs stored values
`AssetCreate` gets `acquisition_cost > 0`, `annual_amortization >= 0` and a model validator for `annual_amortization <= acquisition_cost`. `AssetUpdate` gets the same per-field bounds, but the cross-field rule needs the stored value of whichever field the patch omits, so the update endpoint applies the patch, checks the combined values and raises 422 before committing (the session is not committed on failure). Zero amortization is allowed for assets that do not depreciate. Rows stored before this change are not re-validated; they only meet the rules if patched. **Alternative:** DB `CHECK` constraints too; rejected for now (SQLite-backed tests and the application-layer-enforcement style of this project), and revisitable.

### D5. Frontend: the assets screen is the incomes recipe
New `assets/` folder: `assets-data.ts` (`AssetsData extends CrudData`, path `assets`), `asset-list.ts`/`.html` (a `LedgerTable` config: date, description, cost and annual amortization as money columns, method as text; default sort acquisition date descending; filter on description) and `asset-dialog.ts`/`.html`/`.scss`. Types follow the incomes pattern: `Asset` is `AssetRead` with `amortization_method` required; `AssetInput` narrows money to `string`. The route `bienes` is lazy-loaded under the existing `EntityGate` with a "Bienes" link after Ingresos. `core/labels.ts` gains `Record<AmortizationMethod, ...>` entries for each method's label and its one-line description (shown under the select), and the select iterates the generated `amortizationMethodValues`, preselecting monthly when creating.

The list page renders a short note above the table, because the shared `LedgerTable` has no slot for one: amortization of these assets counts in Modelo 130, so the same depreciation should not also be entered as a gasto in the "Amortizaciones" category (see Risks). The delete message warns that past quarters' Modelo 130 figures will change.

### D6. Dialog validation, including the cost ordering
The dialog reuses `validateMoney` and adds two rules in `core/money-validation.ts`: cost above zero, and amortization not above cost. The ordering check compares the two typed values after normalising them to the backend's dot-decimal strings, by parsing both into integer cents (`BigInt`) — a comparison, not arithmetic on amounts, and no floating point. The backend stays the authority: a 422 is shown as usual. If a typed amount has more than two decimals, the existing money validator already rejects it before the comparison runs.

### D7. Modelo 130 view
The view shows `amortizaciones` as an indented "of which amortizaciones" line directly under gastos deducibles, using the backend string like every other figure. It is not a separate deduction and is not summed with anything in the browser. `schema.ts` is regenerated and committed.

### D8. Where it lives and how it is tested
- Backend tests: table-driven cases for each method and the cap (the numbers in the `tax-reports` spec), the earlier-quarter netting, cross-entity exclusion, 303/390 unchanged, default/unknown method and validation (including a PATCH judged against stored values), all on the existing SQLite fixtures; the pure function is also tested directly.
- Frontend tests mirror the incomes specs: list states, create/edit/delete, method choices from the generated list, validation messages, string payloads, entity switch; the Modelo 130 view spec gains the new line.
- Migration: autogenerate, then verify an upgrade/downgrade/upgrade cycle and `alembic check` against Postgres 16, as was done for the initial migration.

## Risks / Trade-offs

- **Double counting with the `AMORTIZACIONES` expense category** → a user (or imported ContaSimple history) may already record depreciation as a gasto, and Modelo 130 would then deduct it twice. Mitigation: the note on the assets screen; the category is left untouched because existing data may rely on it. A stronger fix (excluding that category when assets exist, or retiring it) is a separate decision.
- **Proration rule not verified against AEAT** → the monthly/quarterly/full-year spreading is an approximation chosen for plausibility, and a bad choice moves a tax payment. Mitigation: the output stays a draft; confirm the rule with the Manual Práctico or the user's gestor before relying on it. Methods are isolated in one function, so correcting one is cheap.
- **A method per asset can be applied inconsistently** → a real return normally uses one criterion consistently. Mitigation: the method descriptions say what each does; no per-entity policy is built.
- **Editing or deleting an asset rewrites past quarters** → the same as for any ledger row; reports are recomputed, never stored. Mitigation: the delete confirmation says so.
- **`full_year` is the most generous method** → by design; its description states it plainly.
- **Existing rows may violate the new validation** → only matters if patched; the patch then must supply valid values. Acceptable for a personal tool.
- **Enum stored by name** → the migration's server default must be the name (`'MONTHLY'`), not the value; a mismatch makes reads fail. Mitigation: covered by the Postgres upgrade check and a test reading a migrated row.

## Migration Plan

1. Add the enum module, model column (with `server_default`) and a new Alembic revision adding `assets.amortization_method` `NOT NULL DEFAULT 'MONTHLY'`.
2. Verify upgrade → downgrade → upgrade and `alembic check` against Postgres 16.
3. Deploy backend; regenerate and commit `schema.ts`; deploy frontend. The API change is additive (a new response field and an optional request field), so an older client keeps working.

Rollback: `alembic downgrade -1` drops the column; Modelo 130 reverts to ignoring assets after the code is reverted.
