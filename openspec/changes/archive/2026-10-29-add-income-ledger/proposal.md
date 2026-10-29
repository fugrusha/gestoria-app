# Proposal

## Why

The backend already stores and serves the Libro de Ingresos, but the web app can only manage gastos, so a user still needs another tool to record the invoices that drive Modelo 130 and 303. Incomes is the next Phase 1 frontend screen and the second ledger of the same shape, which makes now the right moment to pull the gastos list and data access into shared pieces before assets and later screens copy them a third time.

## What Changes

- Add an **Ingresos** screen for the selected entity: list, filter and sort, create, edit and delete incomes, reachable from the main navigation at `/ingresos`.
- Incomes carry invoice number, issue date, client name, optional client tax id and description, base amount, IVA rate, IRPF withholding rate and operation type. The list shows the backend-computed IVA, withholding and total as returned.
- On create, IVA rate, withholding rate and operation type may be left empty so the backend's defaults (21 %, 15 %, taxable) apply, the same way gastos treat their optional fields. On edit they are always sent.
- Extract a **shared ledger table component** from the gastos list. It owns loading / error / not-found / empty / table states, the filter box, sorting, and the add / edit / delete affordances. Each ledger supplies a column configuration, its wording, and what happens on add, edit and delete.
- Extract a **generic CRUD data service** from `ExpensesData` for the `/entities/{id}/<resource>` routes. Gastos and incomes both build on it.
- Move `humanize` and `OPERATION_LABELS` from `expenses/` to `core/` because incomes uses them too.
- Refactor the gastos list onto the shared pieces. Gastos behavior is unchanged: the existing gastos specs and tests pass without rewrites, and that is the acceptance check for the extraction.
- The incomes and gastos dialogs are **not** abstracted; the incomes dialog follows the shape of the gastos dialog.

Out of scope: the assets screen and the Modelo 303 / 390 views (separate changes), any backend change, and any change to how Modelo 130 or 303 are computed.

## Capabilities

### New Capabilities
- `web-income-ledger`: managing the selected entity's Libro de Ingresos from the browser: listing, creating, editing and deleting incomes, with exact money handling and the backend's fixed operation types.

### Modified Capabilities
<!-- None. web-expense-ledger's requirements are unchanged; its behavior is preserved through the refactor. -->

## Impact

- **New code** in `frontend/src/app/`: an `incomes/` feature folder (list, dialog, data service), a shared ledger table component and a generic CRUD data service under `core/`, and an `/ingresos` route plus navigation link in `app.routes.ts` and `app.html`.
- **Refactored code**: `expenses/expense-list.*` and `expenses/expenses-data.ts` are rebuilt on the shared pieces; `humanize` and `OPERATION_LABELS` move to `core/` and the gastos imports follow.
- **No API or backend changes.** The generated types for incomes (`IncomeRead`, `IncomeCreate`, `IncomeUpdate`) already exist in `src/app/api/schema.ts`.
- **Docs**: `ai-docs/roadmap.md` Phase 1 status and the frontend paragraph in `CLAUDE.md` are updated to say incomes is in place.
- **Risk to existing behavior**: the gastos list is the only existing screen touched. Its 306-line list spec and 137-line data spec are the regression net.
