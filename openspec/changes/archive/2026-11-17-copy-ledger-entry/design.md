# Design

## Context

See `proposal.md` for the why and `specs/` for the behaviour. This is a frontend-only change on top of
`move-ledger-forms-to-pages`:

- `LedgerFormPage` (`core/ledger-form-page.ts`) owns the optional `:id`, the entity the page was opened under, the
  loading / not-found / error / ready state (`view`), the leave guard and the way back to the list. A ledger's page
  gives it `item` (a `CrudData.item` `httpResource`, idle without an id) and `hasChanges()`.
- `IncomeForm` / `ExpenseForm` are in *edit* mode exactly when their `income` / `expense` input is set. That flag
  drives more than the title: `required` on the IVA and IRPF fields, the number suggestion, the "amortized" choice,
  the PDF and issue buttons, create-vs-PATCH on submit.
- The create request already does what a copy needs: optional fields omitted fall back to backend defaults, and
  `contact_id` is sent from a `contactId` signal.
- `LedgerTable` emits `add` and `edit`; the two lists navigate with `queryParamsHandling: 'preserve'` so the
  filter and sort (`q`, `sort`, `dir`) ride along to the form and back.
- Both read types already carry `contact_id`; no schema regeneration is needed.

## Goals / Non-Goals

**Goals:**
- A copy is a *create* in every respect except its initial values.
- One shared way to load the source and show its states, not one per ledger.
- A copy never leaks into the list's address, where a later "Add" would silently turn into a copy.

**Non-Goals:**
- A backend copy endpoint, a batch copy, or copying several rows.
- Copy for contactos or bienes.
- Remembering what the user changed in a copy across a reload (no drafts, as for every form page).

## Decisions

**1. The source travels in the URL: `/<ledger>/nuevo?copy=<id>`.**
The page loads it with the same `CrudData.item` it uses for an edit.
*Alternative: router navigation state carrying the list row.* No request, but a reload or a pasted link loses it,
and the row can be stale (a number changed in another tab). *Alternative: a backend `POST .../{id}/copy`.* It saves
before the user has reviewed anything and leaves a stray row on Cancel. The URL costs one `GET` and gives reload,
deep links and the existing 404 / 422 handling for free (the not-found scenarios in the spec are the edit page's).

**2. `LedgerFormPage` separates "the row to load" from "editing".**
It adds `copySource` (the `copy` query parameter, empty treated as absent, ignored when there is an `:id`) and
`sourceId = id ?? copySource`. Ledger pages pass `sourceId` to `item(...)`. `editing` stays `id() !== undefined`,
so titles and the form's edit mode are untouched. `row` (what a form edits) stays edit-only and a new `seed`
is the loaded row when copying. `view` waits for the row whenever `sourceId` is defined, so a copy shows the spinner
and never an empty form.

**3. The forms take a second input, `copyOf`, beside `income` / `expense`; `editing` is still `income() !== undefined`.**
`initial()` reads `income ?? copyOf` for the carried values and then overrides the three that a copy must not carry
(income: invoice number `''`, issue date today; gasto: date today, invoice number `''`). Because `editing` stays
false, everything the create form already does applies unchanged and needs no copy-specific branch: the number
suggestion fills the empty number, optional fields are omitted when empty, the amortized choice starts off and is
offered only while the gasto qualifies, and submit is a `POST`.
*Alternative: reuse the `income` / `expense` input with a `mode` flag.* Rejected: `editing` is read in a dozen
places and each would need to learn a third state.
The income's legal-mention effect starts from the *baseline's* mention, so copied notes are kept (the spec's "Notes
kept"), the same mechanism that keeps the notes of an income opened for editing.

**4. The contact link is seeded, not "picked".**
`contactId` becomes `linkedSignal(() => copyOf()?.contact_id ?? undefined)` (a plain `signal` cannot read an input
at construction), still writable by `pick` / `unpick`. `contactPicked` stays false, so an untouched copy has no
unsaved changes. The guard needs no change: `hasChanges()` is `dirty() || contactPicked()` and a model replaced by
`linkedSignal` is not dirty.

**5. "Today" is the local calendar date, from one helper.**
`todayIso(now = new Date())` in `core/dates.ts` returns `YYYY-MM-DD` from `getFullYear` / `getMonth` / `getDate`,
not `toISOString().slice(0, 10)`: that is the UTC date, which is still the previous day for the first one or two
hours after local midnight in Spain. The parameter lets a test pass a date; the existing form specs already pin
`Date` with fake timers.

**6. A copy's query parameter is removed on every way out, and added by merging.**
The Copy actions navigate with `queryParams: { copy: id }, queryParamsHandling: 'merge'`, so the list's `q` / `sort`
/ `dir` ride along as they do for edit. Leaving does the reverse: the page's save and cancel, the back link in
`LedgerFormFrame` and the list link in its not-found state use `queryParams: { copy: null }` with
`queryParamsHandling: 'merge'` (a `null` removes the parameter, the others are kept). Without this, `preserve` would
put `?copy=<id>` on the list and the next "Add" from the list, which preserves the query too, would open a copy
nobody asked for. An entity switch already navigates to the bare list path.

**7. Copy on a row is an opt-in of `LedgerTable`; on the edit page it is a button the form announces.**
`LedgerTable` gets `copyable = input(false)` and `copy = output<T>()`; when `copyable` it adds a `content_copy` icon
button between edit and delete, named with the row (`ledger.copy`). Ingresos and gastos set it; contactos and bienes
do not, and need no change. On the edit page the form shows a Copy button (not a primary one: next to the PDF
button, per `DESIGN.md`) and emits `copyRequested`; the page navigates, as it already does for `saved` and
`cancelled`, so a form never touches the router.

**8. Copy from an edit page with typed changes asks first, and copies what is stored.**
Going from `/gastos/:id` to `/gastos/nuevo?copy=` leaves the edit route, so the existing leave guard asks "Leave
without saving?" when the form is dirty. The copy is made from the stored entry (the page fetches it by id), not
from the typed values. This avoids a disabled-button rule like the PDF's and loses nothing silently. A confirmation
that then loads the stored values is the honest result.

**9. Text.**
New keys, in both catalogues so the build and `i18n-keys.spec` stay green: `ledger.copy` (row button, with `{{row}}`),
`ledger.form.copy` (the edit page's button), `incomes.form.copy` and `expenses.form.copy` (the page titles, "Copy
income" / "Copiar ingreso", "Copy expense" / "Copiar gasto").

## Risks / Trade-offs

- [The `copy` parameter leaks into the list or a later Add] → decision 6, with a page spec that saves a copy and
  then presses Add on the list and expects an empty form.
- [A source that was deleted between the click and the load] → the same 404 not-found state as a stale edit link.
- [A copied gasto whose source has an asset surprises the user by having no amortization] → the spec says it starts
  off; the form already offers the choice, and nothing is deducted twice because no asset is created.
- [A copied ingreso keeps a client address or notes that belonged to the previous invoice] → both are visible, editable
  fields on the page and copying them is what makes the feature useful for a repeat client.
- [Two tabs: the number suggestion is stale by the time the second saves] → the unique-number check answers 409 and
  the page shows the duplicate-number message, the same as for any new ingreso.
- [The row actions column gets wider on a phone] → checked in the browser at 390 px per `DESIGN.md`, "Checking the UI
  in a browser".

## Migration Plan

None: no backend, data or generated-type change. Ship with the frontend; rolling back removes the button and the
`copy` parameter, and a stale `?copy=` link then opens an empty create page.
