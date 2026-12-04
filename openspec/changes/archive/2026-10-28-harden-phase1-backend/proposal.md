# Proposal

## Why

The Phase 1 backend is scaffolded, but it cannot yet be trusted for filing prep or deployed. No Alembic migration is committed, so `alembic upgrade head` creates nothing; test coverage is one file with four tests; and the Modelo 130/303 calculations are per-quarter simplifications that give wrong figures for Q2-Q4, ignore the 5% difficult-to-justify deduction, ignore partially deductible IVA, and cannot represent reduced-rate, exempt or reverse-charge operations. The Angular frontend should be built once against a stable API, so this hardening comes first.

## What Changes

- Add an IVA operation classification to incomes and expenses (taxable, exempt, non-subject, reverse charge) alongside the existing per-row `iva_rate`, so 0% rates are no longer ambiguous.
- Fix Modelo 303 to apply `deductible_percentage` to IVA soportado, and report IVA by rate (4%, 10%, 21%) with base and cuota, plus separate totals for exempt, non-subject and reverse-charge operations.
- Make Modelo 130 cumulative year-to-date: totals run from 1 January to the end of the requested quarter, minus the pago fraccionado of earlier quarters, then retenciones. **BREAKING**: the `modelo-130` response shape gains YTD and prior-payment fields, and `a_ingresar` for Q2-Q4 changes value.
- Apply the 5% deduction for gastos de difícil justificación in Modelo 130, capped per year.
- **BREAKING**: the `modelo-303` response shape changes (rate breakdown replaces the single `iva_repercutido`/`iva_soportado` pair).
- Add Modelo 390 as the annual rollup of the four Modelo 303 quarters.
- Add tests: CRUD and cross-tenant 404 isolation for incomes, expenses and assets; update and delete; Modelo 130 YTD, 5% deduction; Modelo 303 rate breakdown and partial deductibility; Modelo 390.
- Generate a single initial Alembic migration after the model change, and verify upgrade/downgrade against the Postgres container.

## Capabilities

### New Capabilities
- `ledger-entries`: Libro de Ingresos, Gastos and Bienes de Inversión entries, their IVA classification, and per-entity tenant isolation on every ledger route.
- `tax-reports`: Quarterly Modelo 130 and Modelo 303 computation and the annual Modelo 390 rollup, as drafts for manual entry into AEAT's Sede Electrónica.

### Modified Capabilities

None. `openspec/specs/` is empty, so both capabilities are new and describe the intended behavior, including behavior that already exists.

## Impact

- **Code**: `app/models/income.py`, `app/models/expense.py` (new classification column), `app/schemas/{income,expense,report}.py`, `app/services/reports.py`, `app/api/v1/endpoints/reports.py` (390 route), `alembic/versions/` (first migration), `tests/`.
- **API**: breaking changes to the `modelo-130` and `modelo-303` responses; new `modelo-390` route; new optional field on income/expense create and update. No frontend exists, so no consumer breaks.
- **Data**: none to migrate; no deployed database exists. The initial migration is generated after the model change so there is one migration, not two.
- **Docs**: update `ai-docs/roadmap.md` status and `AGENTS.md` Reports notes.
- **Out of scope**: the Angular frontend, the AEAT Libro Registro Excel export, automated amortization coefficient tables, and a stored record of filed 130 payments (prior quarters are computed, not recorded).

## Assumptions

- Confirmed by the user: the 5% deduction follows the estimación directa simplificada rule (5% of positive net income, capped at EUR 2,000 per year). Task 1.1 still checks the current cap and form placement against AEAT's instructions, as a quick sanity check rather than an open decision.
- Confirmed by the user: prior-quarter 130 payments are recomputed from ledger data rather than read from what was actually filed.
- Confirmed by the user: the full classification set taxable / exempt / non-subject / reverse charge is kept, on both incomes and expenses.
