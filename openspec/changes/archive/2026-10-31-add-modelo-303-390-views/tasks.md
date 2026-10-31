# Tasks

## 1. Backend: total soportado base

- [x] 1.1 Add `total_soportado_base` to `Modelo303Summary` and `Modelo390Summary` in `backend/app/schemas/report.py`, and compute it in `compute_modelo_303` (sum of `base_amount` of taxable expenses) and `compute_modelo_390` (sum of the four quarters); verify with `pytest tests/test_reports.py`
- [x] 1.2 Add tests in `backend/tests/test_reports.py` for the `tax-reports` scenarios: sum across rates, partially deductible expense counts its full base, non-taxable expenses excluded, no expenses gives 0.00, 390 sums four quarters and each `trimestres` entry carries its own value; verify the new tests fail without 1.1 and pass with it
- [x] 1.3 Run the whole backend suite and verify `pytest` passes

## 2. Frontend: types, data access and shared pieces

- [x] 2.1 With the backend running, regenerate the API types with `npm run gen:api` and verify `src/app/api/schema.ts` now has `total_soportado_base` on both summaries and nothing else changed
- [x] 2.2 Add `isNegative` to `frontend/src/app/core/money.ts` (leading `-` with at least one non-zero digit) with unit tests for `-40.00`, `0.00`, `-0.00` and `160.00`; verify with `npm test -- --watch=false`
- [x] 2.3 Add `modelo303(entityId, period)` and `modelo390(entityId, year)` and the `Modelo303` / `Modelo390` types to `reports-data.ts`; extend `reports-data.spec.ts` to verify the URL and params, that a changed period or entity cancels the previous request, and that nothing is requested without an entity
- [x] 2.4 Add a `showQuarter` input (default true) to `PeriodSelector`; extend `period-selector.spec.ts` to verify the quarter control is hidden when false and the existing behavior is unchanged when true

## 3. Frontend: shared IVA summary

- [x] 3.1 Create the shared IVA summary component in `frontend/src/app/reports/` showing devengado rows for 4 %, 10 % and 21 % plus one row per other backend rate, total devengado, soportado base and cuota, the non-taxable figures and the resultado; verify with a component spec
- [x] 3.2 In that spec cover: all fixed rates present, an absent fixed rate shown as 0.00 / 0.00, a 0 % line shown under other rates and not as exempt, rates matched as `"21.00"`, no value summed in the browser, and zero non-taxable figures shown as 0.00

## 4. Frontend: Modelo 303 view

- [x] 4.1 Create `modelo-303-view` (ts, html, scss) using the period selector, the shared summary, a quarter-only note, a note that amounts to offset are not applied, and a draft note; add the `/modelo-303` route in `app.routes.ts` and a nav link in `app.html`
- [x] 4.2 Label the resultado "to pay" when positive and "to offset" when negative via `isNegative`, showing the backend's string unchanged
- [x] 4.3 Add `modelo-303-view.spec.ts` covering default period, changing quarter without showing the old figures, switching entity, positive / negative / zero resultado labels, loading shows no rows or zeros, and error with retry; verify with `npm test -- --watch=false`

## 5. Frontend: Modelo 390 view

- [x] 5.1 Create `modelo-390-view` (ts, html, scss) with the year-only selector, the shared summary for the annual figures, a per-quarter resultado strip from `trimestres` (negative values shown as negative), and the rollup, partial-form and draft notes; add the `/modelo-390` route and nav link
- [x] 5.2 Add `modelo-390-view.spec.ts` covering default year with no quarter control, changing year, switching entity, four quarterly results with a negative one, empty quarters shown as returned, nothing summed in the browser, loading, and error with retry; verify with `npm test -- --watch=false`
- [x] 5.3 Update `app.routes.spec.ts` to verify the two new routes are registered and sit behind the entity gate

## 6. Docs and final checks

- [x] 6.1 Update `CLAUDE.md` (the frontend screens list and the Reports paragraph, which should mention `total_soportado_base`) and `ai-docs/roadmap.md` (Phase 1 status: Modelo 303/390 views done) and verify no remaining text says those views are missing
- [x] 6.2 Run `npm run build` and `npm test -- --watch=false` in `frontend/` and `pytest` in `backend/`, and verify all pass
- [x] 6.3 With the backend and frontend running, open both views against an entity with entries in several quarters and verify the figures match the API responses
