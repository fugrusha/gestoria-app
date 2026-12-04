# Proposal

## Why

The create and edit dialogs of ingresos and gastos have outgrown a 640px modal: contact picker, invoice
number, country and tax id, address, notes with a suggested legal mention, the amortization choice, and for
an income the PDF and "Mark as issued" actions, which already need a second dialog stacked on top. A routed
page gives the form room, a URL that survives a reload and the back button, and a place for unsaved-changes
protection that a dialog cannot offer.

## What Changes

- Adding or editing an ingreso or a gasto opens its own page: `/ingresos/nuevo`, `/ingresos/:id`,
  `/gastos/nuevo`, `/gastos/:id`, under the same session and entity gate as the lists. Saving or cancelling
  returns to the list. The two dialog components are replaced by page components with the same fields,
  validation, contact picker, defaults, number suggestion, legal mention, amortization choice, PDF and
  issue actions; no field and no request changes.
- The edit page loads its row by id (`GET /entities/{id}/incomes/{id}` and `.../expenses/{id}`, which exist
  already), with loading, not-found and error states, so a deep link or a reload works. `CrudData` gains
  `get`.
- Switching legal entity while a form page is open returns to the list: the row belongs to the previous
  entity and the backend answers 404 for it by design.
- Leaving a form page with unsaved changes (back button, navigation link, Cancel) asks for confirmation
  first, with the existing `ConfirmDialog`. A successful save never triggers it. Closing the tab is not
  intercepted.
- The list keeps its text filter and sort in query parameters, so coming back from a form shows the list as
  it was left. `LedgerTable` supports this for every ledger, but only ingresos and gastos change behaviour in
  this change; contactos and bienes keep their dialogs.
- "Mark as issued" stays a confirmation dialog on top of the edit page. Cancelling after marking as issued no
  longer needs to hand the issued income back to a list: the list reloads whenever it is shown again.
- `web-form-layout` and `frontend/DESIGN.md` describe the layout rules for these two forms as pages as well as
  for the remaining dialogs; the real-browser check is repeated for the pages at desktop and phone width.

## Capabilities

### New Capabilities
- `web-ledger-form-pages`: routed create/edit pages for ledger entries that outgrew a dialog: the routes
  and their gate, loading an entry by id with its states, returning to the list on save or cancel, leaving
  when the selected entity changes, protection against losing unsaved changes, and the list's filter and sort
  surviving the round trip.

### Modified Capabilities
- `web-income-ledger`: creating, editing, picking a contact, the invoice-number suggestion, the legal mention,
  the PDF button, "Mark as issued" and the Spanish copy now happen on a page, not in a dialog.
- `web-expense-ledger`: the same for creating, editing, picking a contact, amortizing together with the
  gasto, the note on a gasto that has an asset and the invoice-detail fields.
- `web-form-layout`: the no-overlap and real-browser-check requirements cover the form pages as well as the
  dialogs.

## Impact

- Frontend only (`frontend/src/app/`): new routes in `app.routes.ts`; `incomes/` and `expenses/` replace
  `*-dialog` with `*-form` pages (large spec rewrites, about 2,400 lines of specs move with them);
  `core/crud-data.ts` (`get`); `core/ledger-table.ts` (filter and sort in query params);
  an unsaved-changes guard in `core/`; nav highlighting for `/ingresos/...` and `/gastos/...`; both i18n
  catalogues (page titles; dialog titles go if unused, and `i18n-keys.spec.ts` fails on unused keys);
  `frontend/DESIGN.md`; `AGENTS.md` and `ai-docs/roadmap.md` lose the "next up" item.
- Backend: none. Generated API types: none.
- Not changed: contactos and bienes dialogs, `ConfirmDialog`, the money and date handling, the AEAT and PDF
  outputs.
- Out of scope: `beforeunload` protection, autosave or drafts, staying on the page after a save, a next/previous
  navigation between entries.
