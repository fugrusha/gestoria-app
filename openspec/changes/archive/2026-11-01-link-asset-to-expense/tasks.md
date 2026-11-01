# Tasks

## 1. Data model and migration

- [x] 1.1 Add `Asset.expense_id` (nullable foreign key to `expenses.id`, `ON DELETE RESTRICT`, unique, indexed) and an `Asset` ↔ `Expense` relationship so a gasto can report its asset id; verify the models import and the existing backend suite still passes with `make test-backend`
- [x] 1.2 Create the Alembic revision for the column and run `alembic upgrade head`, `alembic downgrade -1`, `alembic upgrade head` and `alembic check` against the Postgres container; verify all four succeed and an existing asset reads back with a null `expense_id`

## 2. Backend link rules

- [x] 2.1 Add the eligibility function (taxable, 100 % deductible, not `amortizaciones`, judged on the values after the request) and the same-entity check for a gasto id next to `ensure_contact_in_entity` in `api/deps.py`; verify with unit tests for each rejected case and the accepted one in `tests/test_asset_expense_link.py`
- [x] 2.2 Extend the asset schemas and endpoints: optional `expense_id` on create and patch (null allowed on patch to unlink and keep the last cost), cost taken from the gasto and a different supplied cost rejected, cost required when there is no gasto, 409 for a second asset, 422 for a foreign or unknown gasto; verify with tests for every scenario under "An asset can link to the gasto that is its invoice", "A link must point to a gasto of the same entity", "A gasto has at most one asset" and "An existing asset can be linked or unlinked"
- [x] 2.3 Extend the expense schemas and endpoints: `asset_id` on `ExpenseRead`, optional nested `asset` on `ExpenseCreate` creating both in one commit with the description and date defaults, eligibility re-checked on patch, base changes synced to the asset's cost with the amortization-above-cost check, date changes leaving the asset's date alone, and 409 on deleting a gasto that has an asset; verify with tests for "A gasto and its asset can be created together", "A linked asset's cost is the invoice base", "Editing the base cannot push the amortization above the cost", "A linked asset keeps its own start of depreciation" and "A gasto with an asset cannot be deleted", including that a rejected combined create stores neither row
- [x] 2.4 Add a test that after every path that changes either side (create, link, unlink, base patch) a linked asset's cost equals its gasto's base, and an isolation test that a user cannot link, read or create against another user's gasto; verify both pass

## 3. Modelo 130 exclusion

- [x] 3.1 Make `_modelo_130_year_to_date` skip gastos that have an asset, reading the linked expense ids for the entity in one query; verify with tests in `tests/test_modelo_130.py` for the six scenarios of "Modelo 130 counts a gasto that has an asset only through its amortization", including the recomputed earlier quarter and deleting the asset
- [x] 3.2 Add tests in `tests/test_reports.py` that Modelo 303 and 390 include a linked gasto once in its invoice quarter (base 1500.00, cuota 315.00), not in later quarters, and are unchanged by deleting its asset; verify they pass without any change to `compute_modelo_303` or `compute_modelo_390`

## 4. Generated API types and data services

- [x] 4.1 Run `npm run gen:api` with the backend running and commit `src/app/api/schema.ts`; verify `asset_id`, `expense_id` and the nested `asset` appear and `npm run build` still compiles
- [x] 4.2 Update `expenses-data.ts` and `assets-data.ts` for the new fields, narrowing the response types as the existing services do; verify their specs (`expenses-data.spec.ts`, `assets-data.spec.ts`) cover the nested payload as strings and a patch of a linked asset without a cost

## 5. Gastos screen

- [x] 5.1 Add the amortization toggle, fields and eligibility rules to the create gasto dialog (nested payload, start date defaulting to the gasto's date, toggle cleared when the gasto stops qualifying, note for the not-fully-deductible case), with the Spanish and English strings; verify with dialog specs for the six scenarios under "A gasto can be created together with its amortization" and the four under "The amortization choice is offered only for purchases that qualify", answering the contact picker's request as the existing dialog specs do
- [x] 5.2 Mark amortized gastos in the list, add the note to the edit dialog, never offer the toggle when editing, and give `LedgerTable` the optional status-to-key map for delete failures so a 409 shows the translated "delete the asset first" message; verify with list and dialog specs for "A gasto that has an asset says so", including the Spanish copy, and that `core/i18n-keys.spec.ts` passes

## 6. Bienes screen

- [x] 6.1 Mark linked assets in the list, disable the cost field of a linked asset with its note and a link to gastos, and omit the cost from its patch; verify with asset dialog and list specs for the four scenarios of "A linked asset is marked and its cost is read-only"
- [x] 6.2 Extend the screen note and the delete confirmation for linked assets in both languages; verify with specs for the modified "The screen states how assets are used" and "Assets can be edited and deleted" requirements and that `core/i18n-keys.spec.ts` passes

## 7. Documentation and final checks

- [x] 7.1 Update `CLAUDE.md` (the Reports paragraph, the `amortizaciones` overlap paragraph, the `acquisition_date` meaning and the ledger screens), the roadmap status in `ai-docs/roadmap.md` and the backend README if it lists assets; verify by re-reading each paragraph against the code and that no statement says 303 ignores assets without the link exception
- [x] 7.2 Run `make test` and `openspec validate link-asset-to-expense --strict`; verify both succeed
- [x] 7.3 Start `make api` and `make web` and enter a EUR 1,500 laptop with the toggle: verify Modelo 303 shows base 1500.00 and cuota 315.00 in the invoice quarter, Modelo 130 deducts only the amortization, deleting the gasto is refused, and deleting the asset returns the 1500.00 to Modelo 130 gastos

## Workflow follow-up

- Archive the change once the review requirements are satisfied, then check that `openspec/specs/asset-purchase-link/spec.md` exists with its Purpose filled in.
