# Tasks

All commands run from `backend/` using `.venv/bin/python -m pytest` unless noted.

## 1. Confirm AEAT rules

- [x] 1.1 Check AEAT's current Modelo 130 instructions for the 5% difficult-to-justify deduction (regime, cap, whether it appears in the quarterly form) and the treatment of prior payments and retenciones; record the findings in `design.md` Decisions 5 and 7, adjusting spec scenario numbers if they differ. Verify by `openspec validate harden-phase1-backend` passing after the edits.

## 2. Shared money helper and IVA classification

- [x] 2.1 Add a `money()` helper that quantizes to two decimals with `ROUND_HALF_UP`, replace the scattered `quantize(Decimal("0.01"))` calls in `app/models/income.py`, `app/models/expense.py` and `app/services/reports.py`, and add unit tests for half-cent cases. Verify the new tests pass and existing tests still pass.
- [x] 2.2 Add an `OperationType` enum (`taxable`, `exempt`, `non_subject`, `reverse_charge`) in `app/core/`, and an `operation_type` column (default `taxable`, non-native enum) on `Income` and `Expense`. Verify a created entry returns `taxable` by default.
- [x] 2.3 Make `iva_amount` return 0.00 for `exempt` and `non_subject` entries, and expose `operation_type` on the income and expense create, update and read schemas. Verify with tests for default, exempt, non-subject and 0%-taxable entries.

## 3. Ledger coverage tests

- [x] 3.1 Add `tests/test_incomes.py` covering create with computed amounts, list, read, patch, delete (then 404), and 401 without a token. Verify `pytest tests/test_incomes.py` passes.
- [x] 3.2 Add `tests/test_expenses.py` with the same coverage plus rejection of an unknown category (422) and deductible percentage handling. Verify `pytest tests/test_expenses.py` passes.
- [x] 3.3 Add `tests/test_assets.py` with the same lifecycle coverage and manual annual amortization stored as given. Verify `pytest tests/test_assets.py` passes.
- [x] 3.4 Add cross-tenant isolation tests for incomes, expenses, assets and reports (other user's entity yields 404; entry id under the wrong entity yields 404). Verify `pytest -k isolation` passes.

## 4. Report service refactor

- [x] 4.1 Replace the duplicated queries in `app/services/reports.py` with one period-loading helper taking an entity and a date window, keeping current outputs unchanged. Verify the existing Modelo 130 test still passes.

## 5. Modelo 303 and Modelo 390

- [x] 5.1 Apply `deductible_percentage` to IVA soportado in the 303 computation. Verify a test with base 100.00, IVA 21%, deductible 50% yields 10.50.
- [x] 5.2 Replace `Modelo303Summary` with the rate breakdown (`devengado` and `soportado` lists of `{rate, base, cuota}`), totals, `resultado`, and separate exempt, non-subject and reverse-charge figures; update the 303 computation. Verify tests for mixed rates (21% and 10%), a negative result, exempt income, and 0%-taxable versus exempt.
- [x] 5.3 Add `Modelo390Summary`, `compute_modelo_390` and the `GET /entities/{id}/reports/modelo-390?year=` route, rolling up four quarterly 303 results. Verify tests for summed resultados (100, 50, -20, 70 gives 200), an empty year, and isolation 404.
- [x] 5.4 Add 303 and 390 route tests for invalid quarter (422) and quarter boundary dates (31 March versus 1 April). Verify `pytest tests/test_reports.py` passes.

## 6. Modelo 130 cumulative

- [x] 6.1 Add the named constants (`PAGO_FRACCIONADO_RATE`, `DIFFICULT_TO_JUSTIFY_RATE`, `DIFFICULT_TO_JUSTIFY_CAP`) and compute the 5% deduction on positive YTD net income with the annual cap. Verify tests for below-cap (900.00 gives 45.00), capped (100000.00 gives 2000.00) and negative net income (gives 0.00).
- [x] 6.2 Make `compute_modelo_130` use the 1 January to quarter-end window, subtract YTD retenciones and the `a_ingresar` of earlier quarters, floor at 0.00, and update `Modelo130Summary` per design. Verify the Q1 (21.00) and Q2 (pago 342.00, retenciones 300.00, a ingresar 21.00) scenarios, the never-negative case, and that the existing Modelo 130 test is updated to the new figures.

## 7. Migration

- [x] 7.1 With `docker compose up -d`, generate one initial migration with `alembic revision --autogenerate -m "initial schema"` against an empty database and review it for the `operation_type` columns and all tables and indexes. Verify exactly one file exists in `alembic/versions/`.
- [x] 7.2 Run `alembic upgrade head`, `alembic downgrade base`, then `alembic upgrade head` again, and run `alembic revision --autogenerate` into a throwaway file to confirm it is empty (then delete it). Verify all commands exit 0 and the autogenerate diff is empty.

## 8. Docs and integration

- [x] 8.1 Update `ai-docs/roadmap.md` Phase 1 status and the Reports section of `AGENTS.md` for cumulative 130, the 303 breakdown, and 390. Verify no stale statement ("No Modelo 390 yet", "simplified calculation per quarter") remains via grep.
- [x] 8.2 Run the full suite and start the API against the migrated Postgres; call the 130, 303 and 390 endpoints through `/docs` with sample data. Verify `pytest` is green and the three reports return the expected figures.

## Workflow follow-up

- Archive the change after review with `/opsx:archive`.
