# Design

## Context

See proposal.md for why. Today `IncomeList` and `ExpenseList` own a `LedgerTable` and open
`IncomeDialog` / `ExpenseDialog` through `MatDialog`, handing them `{ entityId, income? }` in
`MAT_DIALOG_DATA` and reloading the list when the dialog closes with a saved row. The dialogs hold all the form
logic (Signal Form over a local model, contact picker, number suggestion, legal mention, amortization choice,
PDF and issue); their specs are about 2,400 lines. Constraints that shape the approach:

- `EntitySettings` is the existing routed page with a Signal Form, and `EntityGate` renders every child route
  only once an entity is selected, so a form page can assume `EntityContext.selected()` is set.
- Data is fetched with `httpResource` keyed on the selected entity (cancels a superseded request).
- The backend has `GET /entities/{id}/incomes/{id}` and `.../expenses/{id}`, which answer 404 for a row of
  another entity and 422 for a malformed id. `CrudData` has no `get`.
- `routerLinkActive="active"` on the nav links is a prefix match, so `/ingresos/nuevo` already marks Ingresos.
- Signal Forms' `dirty()` is set by user input through a bound field, not by programmatic model writes. The
  income dialog already relies on this (`invoiceNumber().dirty()` stops the number suggestion).

## Goals / Non-Goals

**Goals:**
- Move the two forms to routes with the least possible change to field logic, validation and requests, so the
  existing behaviour specs carry over almost unchanged.
- No data loss by accident (back button, links, Cancel), no cross-tenant leak through a stale page.

**Non-Goals:**
- `beforeunload`, drafts, autosave, staying on the page after a save, next/previous entry.
- Moving contactos or bienes, or abstracting the forms into a shared form component (the dialogs stay
  deliberately unabstracted, see `AGENTS.md`).
- Any backend or generated-type change.

## Decisions

**1. Two components per ledger: a routed page that loads, and a form that edits.**
`IncomeFormPage` / `ExpenseFormPage` are the route targets. They read the optional `:id`, load the row, show
loading / not-found / error, and render `IncomeForm` / `ExpenseForm` with `entityId` and `income` (or `expense`)
as inputs once the row is present. The form is the old dialog with `MAT_DIALOG_DATA` replaced by inputs and
`dialogRef.close(saved)` replaced by `saved` / `cancelled` outputs the page turns into navigation.
*Why:* the form builds its model from the row synchronously (`initial()`), which is what the existing specs
and logic assume; rendering it only after the load keeps that, and avoids a form that can be saved empty over a
row still loading. *Alternative:* one component that rebuilds its model from a `linkedSignal` when the row
arrives (like `EntitySettings`): fewer files, but the effects (number suggestion, mention, start-date follow)
would have to be guarded against the late refill, and the large spec rewrite gets harder, not easier.
*Specs:* the old dialog specs become form specs driven by `setInput`, plus smaller page specs for routing,
states, entity switch and the guard.

**2. Loading by id: `CrudData.item(entityId, id)` as an `httpResource`.**
It takes a getter for the id (undefined on the create page, so it stays idle) and the selected entity, like
`list`. 404 and 422 both map to not-found; any other failure is the error state with a retry that reloads the
resource. *Alternative:* find the row in the list's resource: breaks on reload and shows stale data.

**3. Query parameters travel with the form URL.**
The list writes its filter and sort to `?q=&sort=&dir=` and the edit/add navigation uses
`queryParamsHandling: 'preserve'`, so `/gastos/abc?q=telef` returns to `/gastos?q=telef` through a plain
`navigate(['/gastos'], { queryParamsHandling: 'preserve' })`. Back button, Cancel, Save and a shared link all
work without a history trick or service. *Alternatives:* `Location.back()` (breaks on a deep link or reload, and
would land on the wrong page after a validation round trip), a state service (invisible, lost on reload).
The form pages ignore the params.

**4. `LedgerTable` keeps its state in the URL only when asked.**
A new `urlState` input (default false) makes it read `q` / `sort` / `dir` from the route and write them back with
`replaceUrl` and `merge`, so typing does not fill the history. Ingresos and gastos set it; contactos and bienes
do not and behave as before. The default sort is omitted from the URL, an unknown sort column falls back to the
default, and the filter is trimmed only when matching, not when stored. *Alternative:* on for all four lists:
simpler, but changes contactos and bienes without a requirement for it.

**5. Unsaved-changes guard: a `canDeactivate` function guard, `dirty() || contactPicked()`.**
The page implements `canLeave()`; the guard (`core/unsaved-changes.ts`) calls it and, when the form is dirty,
opens the existing `ConfirmDialog` (title, message, "Leave" / Cancel focused) and returns its answer. The check
is Signal Forms' own `dirty()` plus a flag for a picked contact (a programmatic fill, so `dirty()` does not see
it), which matches the rule that prefilled values are not changes (number suggestion, category, legal mention,
start-date follow). A page that has just saved, or is leaving because of an entity switch, sets a `leaving` flag
first so the guard passes. *Trade-off:* `dirty()` stays true if the user types and then retypes the original
value; a snapshot comparison would say "no change". Asking once too often is the safe error, and a snapshot
would have to ignore the programmatic fills, which is what `dirty()` already does.
The existing `unsaved()` computed of the income form (it compares the model with the saved row, to disable the
PDF and the issue button) is unchanged and independent.

**6. Entity switch navigates away and bypasses the guard.**
The page watches the selected entity's id; when it changes after the first value, it sets `leaving` and
navigates to the ledger's list with `replaceUrl`, so the back button does not land on a form for the old entity.
There is no confirmation: the typed data belongs to the old entity and cannot be saved under the new one, and
declining the guard would leave a form open under another tenant. This is a deliberate, visible loss limited to
an explicit switch of entity.

**7. Save, cancel and "issued".**
Save success: set `leaving`, `navigate(list, preserve)`. Cancel and the "back to list" link on the page go through
the guard like any navigation. The list component is created fresh on each visit, so its `httpResource`
refetches; the old hand-back of the issued income through `dialogRef.close` disappears and the "Issued then
cancelled" scenario holds without code. "Mark as issued" keeps its `ConfirmDialog` on top of the page and the
PDF keeps `OPEN_BLOB`.

**8. Layout.**
The page is a single column up to a readable width (about 880px) holding the same two-column `.field-grid`
(one column below 600px), a heading, a back link, then the invoice-actions section (income, edit), the error
paragraph and the Save / Cancel row at the end of the form, not sticky. A sticky bar would be a new overlap
risk for `web-form-layout`; the page scrolls instead. The dialog-only SCSS (`mat-dialog-content` padding) is
dropped. No auto-focus beyond what other routed pages do.

**9. i18n.**
`incomes.dialog.new/edit` and `expenses.dialog.*` become `*.form.*`; shared keys `ledger.form.backToList`,
`ledger.form.notFound`, `ledger.form.loadError`, `ledger.form.leave.{title,message,confirm}` are added in both
catalogues. `i18n-keys.spec.ts` fails on unused keys, so dialog keys must go with the dialogs.

## Risks / Trade-offs

- [Large mechanical test rewrite hides a regression] → Move the dialog specs to the form components first with
  `setInput` and no assertion changes, get them green, then add the page, guard and list-URL specs.
- [Guard fires after a successful save, or never fires] → The `leaving` flag is set before every deliberate
  navigation and has its own specs (save, cancel unchanged, cancel changed, back button, entity switch).
- [Entity switch discards typed input without asking] → Accepted and specified; the switcher is an explicit
  action and saving under the wrong entity is the worse outcome.
- [A stale `:id` after `replaceUrl` or a deleted row opened from an old link] → Not-found state with a link to
  the list; covered by the load-by-id scenarios.
- [Layout regressions the jsdom tests cannot see] → Repeat the Playwright check from `frontend/DESIGN.md` for
  both pages at 1280px and 390px, both languages and both colour schemes, with every field focused and with
  hints and errors visible.
- [Query-param sync loops or fills the history] → `replaceUrl`, and the table reads the route only for its
  initial and externally changed state; a spec types, sorts and goes back.
- [Specs that mount `LedgerTable` need a router] → Provide `provideRouter([])` where the URL state is on, as the
  existing specs of other routed views do.

## Migration Plan

No data or API migration. Ship as one frontend change; roll back by reverting it. Existing bookmarks do not
exist for these forms, so no redirects are needed. `ai-docs/roadmap.md` and `AGENTS.md` drop the "next up"
item and describe the pages.
