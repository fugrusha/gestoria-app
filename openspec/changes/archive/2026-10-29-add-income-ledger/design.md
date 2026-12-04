# Design

## Context

See `proposal.md` for motivation and scope, and `specs/web-income-ledger/spec.md` for the behavior. Observed state of the code this change builds on:

- `expenses/expense-list.ts` (144 lines) mixes generic list behavior with gasto specifics. Generic: the view state (`loading` / `error` / `not-found` / `empty` / `table`), the filter and sort signals, the numeric-vs-text compare, the delete flow (confirm, remove, reload, snackbar on failure) and the open-dialog-then-reload flow. Specific: the columns, the filter's searchable text, the wording, the data service and the dialog.
- `expenses/expense-list.html` repeats a state `@switch` and a `mat-table` whose column definitions differ only in header, cell value and money formatting.
- `expenses/expenses-data.ts` (63 lines) is URL construction plus `list` / `create` / `update` / `remove` over `/entities/{id}/expenses`. Nothing in it is gasto-specific except the types.
- `humanize` and `OPERATION_LABELS` live in `expenses/expense-labels.ts`; incomes needs `OPERATION_LABELS`.
- The gastos specs (`expense-list.spec.ts`, 306 lines; `expense-dialog.spec.ts`, 274; `expenses-data.spec.ts`, 137) drive the UI through Material harnesses and the DOM. They pin user-visible strings (`No gastos yet`, `could not be loaded`, `aria-label="Delete gasto from Landlord SL"`) and HTTP URLs, not component internals.
- The generated types `IncomeRead` / `IncomeCreate` / `IncomeUpdate` exist. As with `ExpenseRead`, defaulted response fields (`iva_rate`, `irpf_withholding_rate`, `operation_type`) are optional in the generated type though the backend always sends them.

## Goals / Non-Goals

**Goals:**
- Incomes ships without a second copy of the list state machine, table skeleton or CRUD plumbing.
- Gastos behavior is byte-for-byte unchanged to a user and to the existing specs. Those specs pass without edits; needing to edit one means the abstraction is wrong.
- The assets screen can be built on the same pieces with only a column list, wording and a dialog.

**Non-Goals:**
- Abstracting the dialogs, forms or field markup.
- Pagination, server-side filtering or sorting; the list stays client-side over the full list as in gastos.
- Changing the generated-types workflow, the money helper, or any backend behavior.

## Decisions

### D1. One shared table component driven by a column configuration
A new `LedgerTable` component in `core/` renders the page header (title and add button), the five view states, the filter box and the sortable table. It is generic over the row type (`T extends { id: string }`). Its inputs:

- the list resource (an `httpResource` of `T[]`), from which it derives the view state, and which it reloads after a delete or on retry;
- `columns`: an array of `{ key, header, value: (row) => string, kind?: 'money' }`. `value` is the display text; `kind: 'money'` renders through the existing `MoneyPipe`, right-aligns the cell and sorts numerically on the backend string; other columns sort with `localeCompare`;
- `searchText: (row) => string[]`, the fields the filter matches;
- wording: the singular and plural noun (`gasto` / `gastos`, `ingreso` / `ingresos`), the page title, the filter placeholder, a per-row label used for the action buttons' `aria-label` and a delete-confirmation message;
- `remove: (row) => Promise<void>`, performed after the user confirms.

It emits `add` and `edit(row)`. The page component owns opening its own dialog and, on a saved result, calls `reload()` on the resource it created. **Why a component over a base class or a composable:** the duplicated surface is both TypeScript and a ~25-line state template plus the table skeleton, and only a component removes both. Column config instead of projected `matColumnDef`s keeps the extension point to data (assets and the 303/390 breakdown tables can use it too) and avoids content-projection into `mat-table`, which does not pass column definitions through a wrapper cleanly. **Alternative considered:** a `createLedgerList(config)` composable that returns signals and handlers with each page keeping its template. Lower risk and full template freedom, but the state template and table skeleton would exist three times; rejected because the pattern is already clear from two real ledgers.

The exact strings the gastos specs pin are produced from the noun config, so `No ${plural} yet`, `Your ${plural} could not be loaded.`, `Add ${singular}`, `Add your first ${singular}` and `No ${plural} match the filter.` reproduce the current text exactly. The not-found state still calls `EntityContext.reload()`, so the component injects `EntityContext` itself.

### D2. Delete lives in the shared component, add and edit do not
Confirm, `remove`, reload and the snackbar on failure are identical across ledgers, so the table runs them using the `remove` callback it is given. Opening the create / edit dialog stays in the page component because the dialogs take differently shaped data (`{ entityId, expense }`), and changing that shape would force edits to the existing dialog spec. The page subscribes to the dialog's `afterClosed()` and reloads when it returns a saved row.

### D3. Generic CRUD data service as an abstract base class
`CrudData<Read, Input, Changes>` in `core/` implements `list(entityId)`, `create`, `update`, `remove` over `${API_BASE}/entities/{id}/${path}`, with the subclass supplying `path` and the types. `ExpensesData` and a new `IncomesData` extend it. The public methods and signatures of `ExpensesData` are unchanged, so `expenses-data.spec.ts` stays as it is. **Why a base class:** `@Service()` classes with `inject()` fields extend cleanly, and each ledger keeps a named, injectable service that its dialog and list already depend on. **Alternative:** a `crud<R,I,C>(path)` factory function; rejected because it would change how `ExpensesData` is provided and injected.

### D4. Labels move to `core/`
`humanize` and `OPERATION_LABELS` move to `core/labels.ts`; `expense-labels.ts` is deleted and the gastos imports follow. The category-specific code stays in `expenses/`; there is none today.

### D5. Incomes form follows the gastos dialog
`IncomeDialog` mirrors `ExpenseDialog`: a Signal Forms model of strings, `required` + `validateMoney` / `validatePercentage` rules, `required` on the defaulted fields only when editing, and the same split between `input()` (create, optional fields sent only when filled) and `changes()` (edit, every field sent, emptied optional text as `null`). The fields differ: invoice number, issue date, client name, client tax id (optional), description (optional), base amount, operation type, IVA rate and withholding rate. Labels show `(default 21)` and `(default 15)` when creating, as gastos show their defaults. The small `decimal()` helper stays local to each dialog; it is three lines and extracting it is not worth a module.

### D6. Types and routing
`Income` is `IncomeRead` with the three defaulted fields made required, `IncomeInput` is `IncomeCreate` with money and percentages narrowed to `string`, and `IncomeChanges` is `Partial<IncomeInput>`; all three mirror the gastos types (the money-as-string rule from the frontend-shell design applies unchanged). The screen is lazy-loaded at `/ingresos` under the existing `EntityGate` route, with an Ingresos link after Gastos in the toolbar. The default redirect (`''` to `gastos`) is not changed. The list sorts by issue date descending by default, as gastos do by expense date.

### D7. Where the new code lives and how it is tested
- `core/`: `ledger-table.ts` / `.html` / `.scss`, `crud-data.ts`, `labels.ts`.
- `incomes/`: `income-list`, `income-dialog` (with `.html` / `.scss`), `incomes-data.ts`.
- The existing gastos specs are the acceptance check for the refactor and are not edited. If an unavoidable edit appears (for example an import path), it is limited to that and called out.
- `LedgerTable` gets a focused spec using a small fake row type for what is generic: view states, filter, text vs money sort, delete confirm / cancel / failure, and that no amount is altered.
- Incomes get a list spec (columns, wording, wiring), a dialog spec mirroring the gastos dialog spec for income fields (defaults on create, payload strings, 422 handling, clearing optional fields), and a thin data spec (URL, string payloads).

## Risks / Trade-offs

- **The extraction subtly changes gastos** → the existing 700+ lines of gastos specs run unchanged after the refactor and before any incomes code is written, so a regression is attributable to the refactor; the refactor lands as its own tasks group first.
- **Sort order changes for derived columns** → sorting by `value` (display text) instead of the raw field could reorder, for example, the category column (`Alquiler` vs `alquiler`). Money and date columns are unaffected, and the gastos sort spec will show it; the config can add an optional `sortValue` if a real difference appears.
- **Column config is less flexible than a template** → rich cells (icons, chips) would need an escape hatch. None are needed for incomes, assets or the report tables; add a template hook only when a real column needs it.
- **Shared component is a hub** → its input surface (resource, columns, search, wording, remove) is the cost of removing duplication; it stays one component with plain data inputs and no knowledge of any ledger.
- **Dialog markup stays duplicated** → each field repeats a form-field and error block. Accepted: fields differ per ledger and a field abstraction would be speculative.

## Migration Plan

Additive for incomes; the gastos refactor changes no URLs, data or behavior. Order: extract the shared pieces and move gastos onto them with the gastos specs green, then add incomes, then update `ai-docs/roadmap.md` and `AGENTS.md`. Rollback is reverting the change; there is no data or backend migration.
