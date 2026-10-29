# Tasks

Run frontend commands from `frontend/`. UI labels follow the gastos screen: English with Spanish tax terms kept as-is (Ingresos, IVA, IRPF).

## 1. Extract the shared pieces and move gastos onto them

- [x] 1.1 Record the baseline: run `npm test -- --watch=false` and `npm run build` on the untouched tree and note that all existing specs pass; this is the bar the refactor must meet with no spec edits
- [x] 1.2 Move `humanize` and `OPERATION_LABELS` to `core/labels.ts`, delete `expenses/expense-labels.ts` and update the gastos imports; verify the build and the full test run still pass
- [x] 1.3 Add `CrudData<Read, Input, Changes>` in `core/crud-data.ts` (abstract `path`; `list`, `create`, `update`, `remove` over `/entities/{id}/<path>`) and rebuild `ExpensesData` on it with unchanged public signatures; verify `expenses-data.spec.ts` passes without edits
- [x] 1.4 Add `LedgerTable` in `core/` (page header with add button; loading / error / not-found / empty / table states; filter; sortable table from a column config with text and money kinds; edit and delete buttons; confirm-then-`remove` flow with snackbar on failure), with the wording built from the noun config so the gastos strings are reproduced exactly; verify it compiles in isolation
- [x] 1.5 Write `ledger-table.spec.ts` with a small fake row type covering: spinner (not empty) while loading, empty / error-with-retry / not-found states, filter by configured text and the no-match message, text vs numeric money sort leaving displayed strings untouched, delete confirmed / cancelled / failed (row stays, error shown); verify the spec passes
- [x] 1.6 Rebuild `ExpenseList` as a thin page over `LedgerTable` (column config, search text, wording, dialog open and reload, `remove` callback); delete the template and styles it no longer needs; verify `expense-list.spec.ts` and `expense-dialog.spec.ts` pass **without any edits** and `npm run build` succeeds
- [x] 1.7 Walk the gastos screen by hand against the running backend (list, filter, sort by each column, add, edit, delete, retry on a stopped backend) and confirm it looks and behaves as before the refactor

## 2. Incomes data and form

- [x] 2.1 Add `incomes/incomes-data.ts`: `Income`, `IncomeInput` (money and percentages as `string`) and `IncomeChanges` types and an `IncomesData` service on `CrudData` for `incomes`; write `incomes-data.spec.ts` asserting the URLs, that the request bodies carry `base_amount`, `iva_rate` and `irpf_withholding_rate` as JSON strings, and that update uses PATCH; verify the spec passes
- [x] 2.2 Add `IncomeDialog` (`incomes/income-dialog.*`) following the gastos dialog: required invoice number, issue date, client and base amount; IVA rate, withholding rate and operation type optional on create (labels show `(default 21)` / `(default 15)` and "Default (taxable)") and required on edit; operation type options come from `operationTypeValues`; errors from a rejected save keep the dialog open with input intact; verify by rendering it in a test
- [x] 2.3 Write `income-dialog.spec.ts` mirroring the gastos dialog spec for income fields: required-field errors block submit, create sends only filled optional fields as strings, comma decimals are accepted with digits unchanged, an invalid amount or a percentage above 100 blocks submit, edit pre-fills stored values and sends every field with emptied tax id / description as `null`, a 422 keeps the dialog open with the message; verify the spec passes

## 3. Incomes screen and navigation

- [x] 3.1 Add `IncomeList` (`incomes/income-list.*`) over `LedgerTable` with columns issue date, invoice number, client, base, IVA, IRPF withholding and total (money columns right-aligned), filter on client / invoice number / tax id / description, default sort by issue date descending, and the dialog and delete wiring; verify it renders against a mocked list
- [x] 3.2 Write `income-list.spec.ts` covering: values shown exactly as returned for all seven columns, empty state with add, load error is not shown as empty, 404 shows not-found, switching entity requests the new entity's incomes, create / edit / delete reload the list, delete cancelled changes nothing; verify the spec passes
- [x] 3.3 Add the lazy `/ingresos` route under the existing `EntityGate` children and an Ingresos link after Gastos in `app.html`; verify an unauthenticated visit to `/ingresos` lands on `/login` and the link is marked current when active (extend the existing route / shell spec if one covers navigation, otherwise add a small test)
- [x] 3.4 Walk the incomes screen by hand against the running backend: create with required fields only (backend defaults 21 / 15 / taxable applied), create with all fields, edit the base amount and see recomputed IVA / withholding / total, clear the tax id, delete with cancel then confirm, switch entity, and confirm another user's entity id typed into the URL cannot show data

## 4. Docs and final checks

- [x] 4.1 Update `ai-docs/roadmap.md` Phase 1 status (incomes screen in place; remaining: assets, Modelo 303/390, deployment) and the frontend paragraph in `CLAUDE.md` (incomes feature folder, the shared `LedgerTable` and `CrudData` in `core/`, and the rule that new ledgers are a column config plus a dialog); verify the text matches the code
- [x] 4.2 Run the full `npm test -- --watch=false` and `npm run build`, confirm no gastos spec was edited (`git diff --stat -- frontend/src/app/expenses/*.spec.ts` shows none, apart from import paths if any), and run `openspec validate add-income-ledger --strict`; verify all pass
