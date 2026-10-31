# Proposal

## Why

The backend already computes Modelo 303 (quarterly IVA) and Modelo 390 (annual rollup), but the web app can only show Modelo 130. To file, the user still has to call the API by hand. Closing this finishes the functional scope of Phase 1 and lets the user check the IVA figures next to the boxes of AEAT's form before entering them in the Sede Electrónica.

The form takes IVA deducible as a single base and cuota pair, but the backend returns only the cuota total for soportado. Without a total base the screen cannot match the form unless the browser adds up money, which the project forbids.

## What Changes

- Add a Modelo 303 view for the selected entity and a chosen year and quarter: devengado in fixed rows for 4 %, 10 % and 21 % plus rows for any other rate, soportado deducible as one base and cuota pair, the result, and the exempt, non-subject and reverse-charge figures.
- Add a Modelo 390 view for a chosen year: the annual rollup in the same layout, plus each quarter's result.
- Add `total_soportado_base` to the Modelo 303 and Modelo 390 responses: the sum of the bases of taxable expenses, with no change to any existing field.
- Let the period selector hide the quarter control, for the year-only 390.
- Add `/modelo-303` and `/modelo-390` routes and navigation links.
- Regenerate `frontend/src/app/api/schema.ts`.

## Capabilities

### New Capabilities
- `web-modelo-303-view`: shows one quarter's Modelo 303 figures in the order of AEAT's form, with the period choice, loading and failure states, and a draft note.
- `web-modelo-390-view`: shows one year's Modelo 390 rollup and each quarter's result, with the year choice, loading and failure states, and a draft note.

### Modified Capabilities
- `tax-reports`: Modelo 303 and Modelo 390 report the total taxable base of IVA soportado alongside the existing cuota total.

## Impact

- Backend: `app/schemas/report.py` and `app/services/reports.py` gain one field and its computation; new tests in the reports test module. No migration, no new endpoint.
- Frontend: new `reports/modelo-303-view` and `reports/modelo-390-view`, two new methods on `ReportsData`, a `PeriodSelector` input, routes and nav links, regenerated `schema.ts`.
- The existing Modelo 130 view and its spec are unchanged in behavior.
- Out of scope: carrying negative 303 results forward, IVA on investment goods (the 303 still ignores assets), prorrata, and replicating the full set of Modelo 390 boxes.
