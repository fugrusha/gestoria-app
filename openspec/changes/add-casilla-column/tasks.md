# Tasks

## 1. Research the casillas against AEAT's sources

- [x] 1.1 Read AEAT's 130 instructions, the 2026 303 instructions, the Pre303 calculation workbook and the 2025 390 instructions, and write `ai-docs/casilla-research.md` with a verified / unlabelled table per model and a list of what is unverified. Verify: the file exists, every casilla in it cites a source by short name, and every claim no source confirms is marked UNVERIFIED and repeated in its closing list.

## 2. Backend: the 130's casillas 02 and 03

- [x] 2.1 Add `gastos_casilla_02` and `rendimiento_casilla_03` to `Modelo130Summary` in `backend/app/schemas/report.py` and compute them in `_modelo_130_year_to_date` in `backend/app/services/reports.py` (`gastos_deducibles + deduccion`; `ingresos_computables − gastos_casilla_02`, `money`-rounded, not floored). Verify: `GET /entities/{id}/reports/modelo-130` returns both fields and the OpenAPI document lists them as required.
- [x] 2.2 Add tests in the 130's existing test module for the four spec scenarios: deduction below the cap (145.00 and 855.00), capped (2000.00 and 98000.00), a loss quarter (300.00 and -200.00 with the base and pago still 0.00), and Q2 computed from year-to-date totals; plus one test that every existing figure of an existing fixture is unchanged. Verify: `make test-backend ARGS="-k modelo_130"` passes.
- [x] 2.3 Add a test that `rendimiento_casilla_03` equals `base_pago_fraccionado` whenever the base is positive, and that `gastos_casilla_02 = gastos_deducibles + deduccion_dificil_justificacion` for every quarter of a year with an asset and a gasto that has one. Verify: the test passes and `make test-backend` passes in full.

## 3. Frontend: casillas in the three views

- [x] 3.1 Regenerate `frontend/src/app/api/schema.ts` with `npm run gen:api` (backend running) and commit it. Verify: `npm run build` reports type errors only in the 130 view and its spec, which later tasks fix.
- [x] 3.2 Add `frontend/src/app/reports/casillas.ts` with `M130_CASILLAS`, `M303_CASILLAS` and `M390_CASILLAS` exactly as `ai-docs/casilla-research.md` marks them verified, each with a comment citing that file, and a small `Casilla` display piece that renders `[NN]` in the `.casilla .mono` style with a visually hidden "Casilla NN" prefix (`report.casilla`). Verify: a spec asserts every number in the three constants against an explicit table copied from the spec deltas, and that the 303 and 390 share no number.
- [x] 3.3 Update `Modelo130View`: add the two new rows after the deduction in `FIGURES`, show the casilla beside the seven verified figures, and add the 05 / 07 / 19 note to the notice area. Verify: its English spec asserts casillas 01, 02, 03, 04, 05, 06 and 07 beside their rows, none beside gastos deducibles, amortizaciones, rendimiento neto, the deduction and the base, the twelve figures to the cent, the loss case (-200.00 beside 03 while the base shows 0.00) and the two notes.
- [x] 3.4 Update `IvaSummary` to take an optional casilla map and show casillas beside the matching base and cuota cells, looked up by rate value; pass `M303_CASILLAS` from the 303 and `M390_CASILLAS` from the 390; replace the 303's `RESULT_BOX` by the mapping. Verify: the 303 spec asserts casillas 7 and 9 on a 21 % row returned as absent (0.00), 154 and 155 on a 5 % line, none on a 2 % line, 28 / 29 / 45 on the soportado row, 27 on the total, 122 on reverse-charge incomes, none on exempt, non-subject and reverse-charge gastos, and none while loading or failed.
- [x] 3.5 Add the reverse-charge note to the 303 and 390, shown only when `inversion_sujeto_pasivo_gastos` is not `"0.00"` (compared as strings, no arithmetic), and the 390's note on 85, 658 and 659. Verify: specs for both views show the note with a reverse-charge figure of 400.00 and hide it with 0.00, and the 390 spec asserts casillas 47 and 86 only and no 303 number on the rate rows.
- [x] 3.6 Add the keys to `core/i18n-es.ts` and `core/i18n-en.ts` (`report.casilla`, the 130 gastos and rendimiento labels, the three notes) and a Spanish test for each of the three views asserting the Spanish notes and non-breaking-space formats. Verify: `core/i18n-keys.spec.ts` and `make test-frontend` pass.
- [x] 3.7 Check the three views in the browser at the widths and colour schemes in `frontend/DESIGN.md` ("Checking the UI in a browser") with a quarter that has a loss, one that has a reverse-charge gasto, and a year for the 390. Verify: no horizontal overflow at the narrow width, casillas stay beside their figures in both schemes, and the card layout below 600px still reads.

## 4. Docs

- [x] 4.1 Update `AGENTS.md` (the Reports paragraph: the 130's two new figures and what 02 and 03 are, the soportado base of 28 being the full base, the views' casilla column and the mapping module, the reverse-charge gap), `frontend/DESIGN.md` (the "Tax report" component line and a casilla rule), `ai-docs/roadmap.md` (remove the casilla follow-up) and the open item in `ai-docs/asset-iva-research.md` about the base of casillas 28 / 30 (answered for prorrata, still open for afectación). Verify: a grep for "casilla" in those files finds no statement that contradicts the code or `ai-docs/casilla-research.md`.

## 5. Integration

- [x] 5.1 Run `make test` and `openspec validate add-casilla-column --strict`. Verify: both pass.
- [ ] 5.2 With a registered user and a quarter that has income, a gasto, an asset and a reverse-charge gasto, compare each labelled figure with the Sede's online 130 and 303 forms (the user opens the forms and checks that each casilla number is the one the form shows). Verify: every labelled casilla matches the form, or `ai-docs/casilla-research.md` and the mapping are corrected before the change is archived.

## Workflow follow-up

- Archive the change after review (`/openspec-archive-change`), which updates the `tax-reports`, `web-modelo-130-view`, `web-modelo-303-view` and `web-modelo-390-view` specs.
