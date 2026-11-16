# Tasks

## 1. Shared plumbing

- [x] 1.1 Add `item(entityId, id)` to `core/crud-data.ts`: an `httpResource` over `/entities/{id}/<path>/{id}` that stays idle while the id getter is undefined and is keyed on the selected entity. Cover it in `incomes-data.spec.ts` and `expenses-data.spec.ts` (idle without an id, request URL, refetch on entity change, a 404 and a 422 surface as errors); `make test-frontend` passes those specs.
- [x] 1.2 Add `core/unsaved-changes.ts`: the `canLeave()` interface and a `CanDeactivateFn` guard that returns `true` when the page reports nothing to lose and otherwise asks through `ConfirmDialog` (Cancel focused, confirm label "Leave"). A spec with a stub page covers not dirty, dirty and confirmed, dirty and declined.
- [x] 1.3 Add the shared catalogue keys `ledger.form.backToList`, `ledger.form.notFound`, `ledger.form.loadError`, `ledger.form.leave.title`, `ledger.form.leave.message`, `ledger.form.leave.confirm` to `core/i18n-es.ts` and `core/i18n-en.ts`; `core/i18n-keys.spec.ts` stays green once a template uses them (task 3.2 makes the first use, so land the keys with it if the spec fails on unused keys).
- [x] 1.4 Add the routes `ingresos/nuevo`, `ingresos/:id`, `gastos/nuevo`, `gastos/:id` (`nuevo` before `:id`) under the gated children in `app.routes.ts`, lazy-loaded, with the unsaved-changes guard. Extend `app.routes.spec.ts` to assert the four paths exist behind `authGuard` and that a signed-out visitor to `/ingresos/nuevo` is sent to `/login`.

## 2. List filter and sort in the URL

- [x] 2.1 Give `LedgerTable` an opt-in `urlState` input that reads `q`, `sort` and `dir` from the route's query, writes them back with `replaceUrl` and `merge`, omits the default sort, falls back to the default for an unknown column or direction, and does nothing when the input is false. Extend `core/ledger-table.spec.ts`: filter and sort written to the URL, restored from a URL, default omitted, unknown column ignored, off by default (contactos and bienes specs unchanged); `make test-frontend` is green.
- [x] 2.2 Make the list pages' add and edit actions navigate with `queryParamsHandling: 'preserve'` once the pages exist (tasks 3.4 and 4.4), and set `urlState` on the ingresos and gastos lists.

## 3. Ingresos on a page

- [x] 3.1 Create `incomes/income-form.ts|html|scss` from the income dialog: inputs `entityId` and `income`, outputs `saved` and `cancelled`, no `MatDialog*` for the form itself (the "Mark as issued" confirmation keeps `MatDialog`), `dirty() || contactPicked()` exposed for the guard, dialog-only styles dropped. Move `income-dialog.spec.ts` to `income-form.spec.ts` driven by `setInput` with the assertions unchanged where they do not mention closing; `make test-frontend` is green for it.
- [x] 3.2 Create `incomes/income-form-page.ts|html` (the route target): reads `:id`, loads through `item`, shows loading, not-found (404 and 422) with a link to the list, and error with retry, renders the form once the row is there (or at once on `/nuevo`), implements `canLeave()`, and navigates to the list with `queryParamsHandling: 'preserve'` after a save or a cancel. Add `income-form-page.spec.ts` for deep link, loading, 404, 422, error and retry, save returning to the list with its query, cancel, the guard (unchanged, changed and confirmed, changed and declined, after a save, a picked contact counts, prefilled values do not) and the issued-then-cancelled case.
- [x] 3.3 Make the page leave on an entity switch: when the selected entity's id changes after the first value, set the leaving flag and navigate to `/ingresos` with `replaceUrl`, without the confirmation. Spec: switch on an edit page and on a create page, with and without typed input.
- [x] 3.4 Change `IncomeList` to navigate (`/ingresos/nuevo`, `/ingresos/:id`) instead of opening the dialog, delete `income-dialog.*`, and update `income-list.spec.ts` (`clickAdd` and the edit helper become route assertions; the list no longer reloads from a dialog result). Update the `incomes.dialog.*` keys to `incomes.form.*` in both catalogues and the page title in Spanish and English; `i18n-keys.spec.ts` and `make test-frontend` are green.
- [x] 3.5 Update `CLAUDE.md` where it describes the income dialog, the invoice PDF and issue buttons, the contact picker and the specs that must answer `GET .../incomes/next-number`, so it describes the page and the form spec. Verify by reading the changed paragraphs against the code.
- [x] 3.6 Check `/ingresos/nuevo` and an edit page in a real browser with the Playwright recipe of `frontend/DESIGN.md` at 1280px and 390px, in both languages and both colour schemes: every field focused, hints and errors showing, the contact picker and the selects open, nothing overlapping, Save and Cancel reachable. Fix what it shows.

## 4. Gastos on a page

- [x] 4.1 Create `expenses/expense-form.ts|html|scss` from the gasto dialog with the same contract as task 3.1 (the amortization choice, the note on a gasto that has an asset and the contact picker unchanged). Move `expense-dialog.spec.ts` to `expense-form.spec.ts` driven by `setInput`; `make test-frontend` is green for it.
- [x] 4.2 Create `expenses/expense-form-page.ts|html` and `expense-form-page.spec.ts` with the behaviour and cases of task 3.2 (deep link, loading, 404 and 422, error and retry, save and cancel, the guard, a picked contact), reusing the page logic from the incomes page where it is the same instead of copying it.
- [x] 4.3 Make the gastos page leave on an entity switch as in task 3.3, with its spec.
- [x] 4.4 Change `ExpenseList` to navigate instead of opening the dialog, delete `expense-dialog.*`, update `expense-list.spec.ts`, rename `expenses.dialog.*` keys to `expenses.form.*`, and keep the 409 delete message for a gasto with an asset; `i18n-keys.spec.ts` and `make test-frontend` are green.
- [x] 4.5 Update `CLAUDE.md` where it describes the gasto dialog, the create gasto amortization choice and the specs that must answer the picker's request. Verify by reading the changed paragraphs against the code.
- [x] 4.6 Check `/gastos/nuevo` (including the amortized choice on) and an edit page of a gasto that has an asset in a real browser as in task 3.6; fix what it shows.

## 5. Docs and integration

- [x] 5.1 Update `frontend/DESIGN.md`: the "Create / edit dialog" component entry gains the form page (single column up to about 880px holding the two-column `.field-grid`, heading and back link, actions at the end, not sticky), the submission error stays on the page with the input intact, and the browser-check recipe covers pages as well as dialogs.
- [x] 5.2 Edit the Purpose of `openspec/specs/web-form-layout/spec.md` (the delta cannot) so it names form pages as well as dialogs; read it back.
- [x] 5.3 Remove the "Add and edit ingresos and gastos on a page" item from "Next up" in `ai-docs/roadmap.md` and record the pages in the Phase 1 status paragraph; read it back for consistency with the code.
- [x] 5.4 Run `make test` (backend and frontend) and `openspec validate move-ledger-forms-to-pages --strict`; both pass. Click through add, edit, save, cancel with changes, back button, filter and sort round trip, entity switch and a reload on an edit URL against the running app (`make api`, `make web`) and note any gap.

## Workflow follow-up

- Archive the change once the tasks above are ticked (`/opsx:archive`).
