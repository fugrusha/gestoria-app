# Tasks

## 1. Research key I against AEAT's primary sources

- [x] 1.1 Read the key I conditions (Reglamento del IVA art. 79 and 80, AEAT instructions and manual) and add a "Key I (purchases of services)" section to `ai-docs/modelo-349-research.md` in the same CONFIRMED / CONTRADICTED / UNVERIFIED form, covering: the conditions, exclusion of services exempt in Spain and of art. 70 LIVA cases, the period rule for a purchase (accrual date versus invoice date), a provider without a VAT number, and netting of provider credit notes. Verify: every statement in the section cites a source, and every claim no source confirms is marked UNVERIFIED and added to the file's list at the end.
- [x] 1.2 Compare the findings with `design.md` and the two spec deltas. Verify: either nothing contradicts the mirror rule, or the artifacts are updated (`/opsx:update`) before section 2 starts.

## 2. Backend: key I in the report

- [x] 2.1 Generalise `_classify_349` in `backend/app/services/reports.py` to take an entry's operation type, country and tax id plus the key's qualifying operation type, and use it for incomes with unchanged results. Verify: the existing `backend/tests/test_modelo_349.py` classification tests pass untouched.
- [x] 2.2 Add `_load_expenses` by `expense_date` and group qualifying incomes and gastos by `(clave, country, vat_number)`, sorted key then country then VAT, in `compute_modelo_349`. Verify: a test with an income and a gasto for the same German VAT number gets two operators, S and I, and a test with two gastos for one Irish number gets one operator with the summed base.
- [x] 2.3 Change `Modelo349Operator.clave` to `Literal["S", "I"]`, replace `total_base` and `total_operadores` with `totales` (always S and I), and replace the review item with the neutral shape (`source`, `entry_id`, `reference`, `date`, `party_name`, `reason`) in `backend/app/schemas/report.py`. Verify: the OpenAPI document shows the new fields and a test asserts both totals are 0.00 / 0 for an empty quarter.
- [x] 2.4 Add the gasto review reasons and ordering (incomes and gastos in one list by date then reference). Verify: tests for missing country, missing VAT number, prefix mismatch, a gasto with no invoice number, and a mixed list ordered by date.
- [x] 2.5 Add tests for the exclusions (taxable, exempt, ES and non-EU reverse-charge gastos are neither counted nor flagged), the Greek `EL` prefix, separator normalisation, a provider credit note netting to zero and being flagged, quarter boundaries on `expense_date`, other entities excluded, 404 for a foreign entity. Verify: `make test-backend ARGS="tests/test_modelo_349.py"` passes.
- [x] 2.6 Add the consistency tests against Modelo 303 (key I total equals `inversion_sujeto_pasivo_gastos` when every reverse-charge gasto qualifies, lower by the base of a US provider's gasto when one does not) and leave every 303 and 390 figure unchanged. Verify: `make test-backend` passes in full.
- [x] 2.7 Add a reconciliation test between the 349's key I operators and the libro registro's clave `09` rows on the same fixtures, documenting where they differ (a prefix mismatch). Verify: the test passes and its docstring names the difference.

## 3. Frontend: both keys in the view

- [x] 3.1 Regenerate `frontend/src/app/api/schema.ts` with `npm run gen:api` (backend running) and commit it. Verify: `npm run build` reports type errors only in the 349 view and its spec, which section 3 then fixes.
- [x] 3.2 Update `frontend/src/app/reports/modelo-349-view` to show the key in each row, one total and operator count per key from `totales` (nothing added across keys), and review rows for incomes and gastos with the source, the optional invoice number, and a pointer to Ingresos or Gastos. Verify: the view spec's fixture (deliberately inconsistent) shows the backend's totals, an S and an I row for one VAT number, and an income and a gasto review row.
- [x] 3.3 Add i18n keys in `core/i18n-es.ts` and `core/i18n-en.ts` for the two keys' labels, per-key totals, the gasto review wording (provider instead of client) and the revised scope note (provided and bought services, goods and rectifications not included, purchases taken as services). Verify: `core/i18n-keys.spec.ts` passes (no key missing or unused).
- [x] 3.4 Update the English and Spanish tests of the 349 view for the new fixture and notes, including the non-breaking-space formats. Verify: `make test-frontend` passes.
- [x] 3.5 Check the view in the browser at the widths and colour schemes in `frontend/DESIGN.md` ("Checking the UI in a browser") with a quarter holding an S operator, an I operator and one review row of each kind. Verify: no horizontal overflow, the key is readable, and totals per key are distinct.

## 4. Docs

- [x] 4.1 Update `CLAUDE.md` (the Modelo 349 paragraph: key I rule, per-key totals, neutral review item, services-only assumption, the period by `expense_date`, what is still unverified), `ai-docs/roadmap.md` (remove purchases of services from the 349 follow-ups and the sentence at the Phase 1 status) and the 349 mention in `ai-docs/mission.md` if it says services provided only. Verify: a grep for "key I" and "purchases of services" finds no statement that contradicts the code.

## 5. Integration

- [x] 5.1 Run `make test` and `openspec validate add-modelo-349-purchases --strict`. Verify: both pass.
- [x] 5.2 With a registered user, create a reverse-charge gasto from an Irish provider with a matching VAT number and check it appears as a key I operator in Modelo 349 in the browser, then remove its country and check it moves to the review list. Verify: both states are seen in the running app.

## Workflow follow-up

- Archive the change after review (`/opsx:archive`), which updates the `tax-reports` and `web-modelo-349-view` specs.
