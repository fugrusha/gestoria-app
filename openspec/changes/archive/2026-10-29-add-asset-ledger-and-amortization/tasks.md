# Tasks

## 1. Backend: amortization method and asset validation

- [x] 1.1 Add `AmortizationMethod` (`monthly`, `quarterly`, `full_year`) in `backend/app/core/amortization.py` and the `Asset.amortization_method` column (`Enum(..., native_enum=False, length=20)`, `default=MONTHLY`, `server_default="MONTHLY"`); verify `python -c "from app.models.asset import Asset"` imports cleanly from `backend/`.
- [x] 1.2 Generate the Alembic revision (`alembic revision --autogenerate`), make it add `assets.amortization_method` `NOT NULL DEFAULT 'MONTHLY'` (the enum **name**, as `operation_type` is stored), and verify against the Postgres container: `alembic upgrade head`, `downgrade -1`, `upgrade head` all succeed and `alembic check` reports no drift.
- [x] 1.3 Verify existing rows survive: on Postgres, upgrade to the initial revision, insert an asset row, upgrade to head, and read it through `GET /assets` returning `amortization_method` `"monthly"` (spec: Existing assets keep working).
- [x] 1.4 Extend `schemas/asset.py`: optional `amortization_method` (default monthly) on `AssetCreate`, optional on `AssetUpdate` (no `null`), always on `AssetRead`; add `acquisition_cost > 0`, `annual_amortization_amount >= 0` and, on create, a model validator for amortization <= cost. Verify with new tests in `backend/tests/test_assets.py` for default method, explicit quarterly/full-year, unknown method (422), cost 0 (422), negative amortization (422), amortization above cost on create (422), and amortization 0.00 accepted.
- [x] 1.5 In `endpoints/assets.py` `update_asset`, judge the patch against the stored values of omitted fields and respond 422 without committing when amortization would exceed cost or cost would drop below it. Verify with tests: a cost-1000.00 asset patched with only amortization 1500.00 returns 422 and a re-read shows it unchanged; lowering only the cost below the stored amortization returns 422.
- [x] 1.6 Run `pytest` from `backend/` and verify the whole suite passes, including `test_isolation.py` (its asset payload and patch stay valid under the new rules).

## 2. Backend: amortization calculation

- [x] 2.1 Add `backend/app/services/amortization.py` with one pure function (acquisition date, cost, annual amount, method, year, quarter) returning the year-to-date amortization as a cent-rounded `Decimal`, using `fractions.Fraction` for the acquisition-year portion, Q/4 afterwards, the closed-form prior-years total and the cap from design D2; no session or model dependency. Verify it imports without touching the database.
- [x] 2.2 Add `backend/tests/test_amortization.py`, table-driven with the figures in the `tax-reports` spec: monthly 0.00 / 50.00 / 125.00 for Q2-Q4 2025; quarterly 75.00 / 150.00 for Q3-Q4 2025; full year 0.00 then 300.00; Q1 / Q2 2026 75.00 / 150.00 for every method; not-yet-acquired periods 0.00 (including a past-year and an earlier-quarter case); 8.33 rounding for a December monthly acquisition of annual 100.00; capped 2029 (150.00, 175.00, 175.00) and 0.00 in 2030; zero annual amortization returns 0.00. Verify `pytest tests/test_amortization.py` passes.

## 3. Backend: Modelo 130 includes amortization

- [x] 3.1 Add `amortizaciones` to `Modelo130Summary` and, in `_modelo_130_year_to_date`, load the entity's assets with `acquisition_date < end`, sum each asset's amortization for `(year, quarter)` and add it to `gastos_deducibles` (so `rendimiento_neto` and the earlier-quarter recomputation pick it up). Verify by hitting `GET .../reports/modelo-130` in a test returning the new field.
- [x] 3.2 Add tests in `backend/tests/test_modelo_130.py` for: Q1 income base 1000.00, expense base 100.00 and a 75.00-amortization asset giving `amortizaciones` 75.00, `gastos_deducibles` 175.00, `rendimiento_neto` 825.00; no assets giving 0.00 and unchanged figures; a second entity without assets reporting 0.00; Q2 netting earlier quarters' amortized payments. Update any existing assertion on the full summary shape. Verify they pass.
- [x] 3.3 Add a test that an entity with assets returns identical Modelo 303 and Modelo 390 bodies to the same ledger without assets, and extend `test_isolation.py` if the reports loop does not already cover the new field. Verify `pytest` passes in full.

## 4. Frontend: regenerated API types

- [x] 4.1 With the backend running, run `npm run gen:api` in `frontend/` and commit the updated `src/app/api/schema.ts`; verify it contains `amortizationMethodValues` (`['monthly', 'quarterly', 'full_year']`), `amortization_method` on the asset types and `amortizaciones` on `Modelo130Summary`.
- [x] 4.2 Extend `src/app/api/schema.spec.ts` with the method list and add `amortizaciones` to the Modelo 130 fixtures in `reports/reports-data.spec.ts` and `reports/modelo-130-view.spec.ts`; verify `npm test -- --watch=false` compiles and passes before any UI change.

## 5. Frontend: Modelo 130 view

- [x] 5.1 Add the "of which amortizaciones" row directly under Gastos deducibles in `reports/modelo-130-view.ts` (an indented, non-total row with its own style in the `.scss`, value straight from `amortizaciones`, no derivation). Verify in `modelo-130-view.spec.ts` that ten figures render, the row sits under gastos deducibles showing the backend string (e.g. 175.00 and 75.00), and nothing is summed in the browser.

## 6. Frontend: assets data, labels and validation

- [x] 6.1 Add `AmortizationMethod` label and description records to `core/labels.ts`, keyed by the generated type (monthly, quarterly, full year, each with a plain-words description of the acquisition-year treatment, `full_year` stating it is the most generous); verify `npm run build` type-checks.
- [x] 6.2 Add to `core/money-validation.ts` a rule that a money field is above zero and a rule that one money field is not above another, comparing the normalised strings as integer cents with `BigInt` (no floats; `parseDecimalInput` already guarantees at most two decimals). Verify in a spec: 0 and 0.00 rejected as cost, 0 accepted as amortization, 200.01 against cost 200.00 rejected, equal accepted, comma input handled, empty values left to `required`.
- [x] 6.3 Add `assets/assets-data.ts` (`AssetsData extends CrudData`, path `assets`; `Asset` = `AssetRead` with `amortization_method` required, `AssetInput` with money narrowed to `string`, `AssetChanges`) and `assets/assets-data.spec.ts`; verify it follows `incomes-data.spec.ts`: URLs under `/entities/{id}/assets`, string payloads, update and delete.

## 7. Frontend: asset dialog

- [x] 7.1 Build `assets/asset-dialog.ts` / `.html` / `.scss` on the incomes dialog pattern: description, acquisition date, cost, annual amortization, and a method select over `amortizationMethodValues` with labels and the selected method's description, monthly preselected on create, and every field (including the method) sent on both create and edit. Verify with `asset-dialog.spec.ts`: required-field messages, create payload as strings (`"1200.00"`, `"300.00"`), chosen quarterly method sent, comma input, edit pre-filled including the method, a 422 keeping the dialog open with input intact.
- [x] 7.2 In the same spec, verify the validation scenarios: cost 0 blocked, amortization above cost blocked with the error on the amortization field, amortization 0 accepted, unparseable amount blocked.

## 8. Frontend: assets screen and navigation

- [x] 8.1 Add `assets/asset-list.ts` / `.html` as a `LedgerTable` config (columns date, description, cost, annual amortization, method; default sort date descending; filter on description; wording "bien" / "bienes", title "Bienes de inversión") with the intro note above the table (amortization counts in Modelo 130; do not also enter it as a gasto in the amortizaciones category), the delete message warning that past Modelo 130 quarters change, and the dialog opened from `add` / `edit` with a reload on save. Verify with `asset-list.spec.ts` modelled on `income-list.spec.ts`: list, empty, loading, load failure, not-found, filter by description, numeric sort by cost, create/edit/delete flows including cancel and failure, the note shown with and without assets, the warning in the confirmation, entity switching discarding a slow old response.
- [x] 8.2 Add the `bienes` route (lazy-loaded under `EntityGate`) in `app.routes.ts` and a "Bienes" link after Ingresos in `app.html`. Verify with the route spec (`app.routes.spec.ts`) that signed-out users are sent to sign-in and with `app.spec.ts` that the link is marked as the current page when active.

## 9. Docs and integration

- [x] 9.1 Update `CLAUDE.md` (the frontend now includes the assets screen, remaining screens are Modelo 303/390; the Reports paragraph notes Modelo 130 includes asset amortization by per-asset method, capped at cost, and that the frontend checks amortization against cost by comparison only) and `ai-docs/roadmap.md` (assets screen no longer missing; amortization now feeds Modelo 130 with the three methods; coefficient tables still deferred). Verify no remaining text calls the assets screen or amortization missing.
- [x] 9.2 Run the full backend (`pytest`) and frontend (`npm test -- --watch=false`, `npm run build`) suites and verify they pass.
- [x] 9.3 Run the app end to end (backend with Postgres, `npm start`): create an asset acquired mid-year with each method, check the Bienes list, then verify the Modelo 130 view's amortizaciones line and gastos deducibles change with the method as the `tax-reports` spec scenarios predict, and that deleting the asset returns the figures to their former values.

## Workflow follow-up

- Confirm the proration rules against the AEAT Manual Práctico or the user's gestor before relying on the figures for a filing (flagged in the proposal and design).
- Decide separately what to do with the `AMORTIZACIONES` expense category (excluding it when assets exist, or retiring it).
- Archive the change after the project's review requirements are satisfied.
