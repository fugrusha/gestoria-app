# Tasks

## 1. Verify AEAT facts before building

- [x] 1.1 Using the `research` skill and AEAT primary sources, write `ai-docs/modelo-349-research.md` answering: the conditions for operator key S (services to EU businesses), the VAT-number format the Sede Electrónica form takes (with or without the country prefix), whether amounts take cents, and the quarterly filing condition; verify each answer cites its source and that every item the file marks unverified is also noted in `design.md` Risks
- [x] 1.2 If any answer contradicts `design.md` D1, D3 or D9 or a `tax-reports` / `web-modelo-349-view` scenario, update that artifact with `/opsx:update` before moving on; verify `openspec validate add-modelo-349 --strict` still passes

## 2. Backend: client country on incomes

- [x] 2.1 Create `backend/app/core/eu.py` with the EU-27 ISO codes, the ISO-to-VAT-prefix map (Greece `EL`), `normalise_vat`, and a pure function that says whether a country and tax id are consistent (EU country other than ES, tax id starting with letters other than the country's prefix is not); add `backend/tests/test_eu.py` with an explicit 27-row table, the ES / US / GB / XI cases, normalisation of spaces, dots, hyphens and case, and a tax id with no leading letters; verify with `pytest tests/test_eu.py`
- [x] 2.2 Add `client_country` (`String(2)`, nullable) to the `Income` model and to the income schemas (`IncomeBase`, `IncomeUpdate`, `IncomeRead`), rejecting anything that is not two upper-case ASCII letters and applying the prefix check on create; verify with new tests in `backend/tests/test_incomes.py` for the `ledger-entries` scenarios: stored, optional, cleared by null, malformed (`de`, `DEU`, `1A`) gives 422, matching prefix, Greek `EL` accepted and `GR` rejected, mismatch gives 422, no-prefix tax id accepted as given, missing tax id, US / ES unchecked
- [x] 2.3 In the income PATCH endpoint judge the prefix rule on the merged stored and requested values, like the asset amortization check; verify with tests that patching only the country to FR on a DE income with a DE tax id gives 422 and leaves the income unchanged, and that patching country and tax id together succeeds
- [x] 2.4 Generate the Alembic revision (`alembic revision --autogenerate`) after `ac4931b5ee59` adding the nullable column, and verify an upgrade, downgrade, upgrade cycle and `alembic check` against the Postgres container, and that existing incomes read back with a null country
- [x] 2.5 Run the whole backend suite and verify `pytest` passes with no changes to the Modelo 130, 303 or 390 tests

## 3. Backend: Modelo 349 report

- [x] 3.1 Add `Modelo349Summary` and its operator and review-item schemas to `backend/app/schemas/report.py` as in `design.md` D5; verify the OpenAPI document lists them
- [x] 3.2 Implement the classification (operator, review with a reason, or not applicable) and `compute_modelo_349` in `backend/app/services/reports.py` with an incomes-only quarter query, grouping by country and normalised VAT, the latest-income name, the ordering from D4 and the non-positive flag; verify with the unit-level tests in 3.4
- [x] 3.3 Add `GET /entities/{entity_id}/reports/modelo-349` with `year` and `quarter` (1 to 4) behind `get_owned_entity` in `backend/app/api/v1/endpoints/reports.py`; verify a request returns the summary and an invalid quarter gives 422
- [x] 3.4 Add `backend/tests/test_modelo_349.py` covering every `tax-reports` Modelo 349 scenario: one client with two incomes, two clients, name from the latest income, empty quarter, taxable / ES / non-EU excluded without review, Greek prefix, normalised VAT numbers, missing country / VAT number / prefix mismatch each reviewed and excluded from totals, credit note netting to zero and to a positive remainder, quarter boundaries 31 March and 1 April, other entities excluded, another user's entity 404, and the consistency checks with the Modelo 303 non-subject figure; verify with `pytest tests/test_modelo_349.py`
- [x] 3.5 Add to `test_reports.py` or `test_modelo_349.py` a check that Modelo 303 and 390 responses are identical with and without client countries on the incomes; verify it passes
- [x] 3.6 Update the Reports paragraph of `AGENTS.md` for the 349 (services provided only, derived eligibility, review list, quarter by issue date, what is not modelled) and verify no text there contradicts the spec; run `pytest` and verify the full suite passes

## 4. Frontend: types, data access and the income form

- [x] 4.1 With the backend running, regenerate the API types with `npm run gen:api` and verify `src/app/api/schema.ts` gains `client_country` on the income types and `Modelo349Summary` and nothing else changes
- [x] 4.2 Create `frontend/src/app/core/countries.ts` with the ISO 3166-1 alpha-2 codes, the EU members first, the EU ISO-to-VAT-prefix table, and a helper giving a country's display name through `Intl.DisplayNames` for the current language; verify with `countries.spec.ts`: 27 EU entries with Greece `EL`, EU members listed first, no duplicates, names differ between Spanish and English for Germany, and an unknown code falls back to the code
- [x] 4.3 Add the country select and the VAT-prefix hint to the income dialog (`income-dialog.ts` / `.html`) with es and en keys, sending `client_country` only when set and `null` to clear it; verify in `income-dialog.spec.ts`: create with a country, left empty sends none, edit pre-fills, clearing sends null, the hint reads "DE" for Germany and "EL" for Greece and is absent for Spain, and a 422 keeps the form open with the input intact
- [x] 4.4 Add a Spanish-language test for the income dialog's new field, following the convention in `AGENTS.md`, and verify `npm test -- --watch=false` passes including `i18n-keys.spec.ts`

## 5. Frontend: Modelo 349 view

- [x] 5.1 Add `modelo349(entityId, period)` and the `Modelo349` type to `reports-data.ts`; extend `reports-data.spec.ts` to verify the URL and params, that a changed period or entity cancels the previous request, and that nothing is requested without an entity
- [x] 5.2 Create `modelo-349-view` (ts, html, scss) following `Modelo303View`: period selector, scope and draft notices, operators table with `.mono` VAT numbers and the unit in the base header, the backend's total base and number of operators, the no-operations message, loading / error / retry, and the non-positive warning; add the es and en keys, with `m349.reason.<reason>` keys built from a literal prefix so the key guard can see them
- [x] 5.3 Add the per-row copy buttons for VAT number and base (`formatAeat`), the status region, and the snackbar on a failed copy, clearing the message when the period changes; add the `/modelo-349` route in `app.routes.ts` and the link in the Modelos AEAT group of `app.html`
- [x] 5.4 Add `modelo-349-view.spec.ts` covering every `web-modelo-349-view` scenario: default period, changing quarter without showing old operators, switching entity, operators shown with the backend's total even when it differs from the rows, no-operations message, copy base / copy VAT / copy failure / message cleared on period change, review items with a sentence per reason and no section when empty, non-positive warning, scope and draft notes, loading shows nothing, error with retry; plus a Spanish test and an English test; verify with `npm test -- --watch=false`
- [x] 5.5 Extend `app.spec.ts` / `app.routes.spec.ts` to verify the Modelo 349 link, its current-page marking and that the route sits behind the entity gate and redirects a signed-out visitor to sign-in
- [x] 5.6 Update the Frontend paragraphs of `AGENTS.md`, `ai-docs/roadmap.md` (Phase 1 status; Modelo 100 and a filings record noted as deferred) and `ai-docs/mission.md` (core capabilities), and verify none of them still describes the 349 as missing or the income ledger without a client country
- [x] 5.7 Add the quarter-attribution sentence (issue date versus AEAT's accrual date) to the scope notice, in the `m349` es and en keys and `modelo-349-view.html`, per the `web-modelo-349-view` scenario added after the research; verify with a case in `modelo-349-view.spec.ts` in English and Spanish and that `npm test -- --watch=false` passes

## 6. Final checks

- [x] 6.1 Run `npm run build` and `npm test -- --watch=false` in `frontend/` and `pytest` in `backend/`, and verify all pass; run `openspec validate add-modelo-349 --strict`
- [x] 6.2 With the backend and frontend running, create non-subject incomes for a German, an Irish and a Greek client across two quarters plus one without a country, open the Modelo 349 view for each quarter, and verify the operators, totals, review list and copied values match the API responses and the Modelo 303 non-subject figure

## Workflow follow-up

- Archive the change after review, then verify the main specs gained the new capability and the added requirements.
