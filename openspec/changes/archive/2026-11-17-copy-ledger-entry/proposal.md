# Proposal

## Why

Most of an autónomo's entries repeat: the same client invoiced every month, the same provider's subscription
every quarter. Today each one is typed again from an empty form (or rebuilt through the contact picker, which
fills only the party and its defaults, not the amount, the description or the notes). A copy of an earlier
ingreso or gasto, with only the date and the number changed, removes most of that typing. It is in the roadmap
under "Next up".

## What Changes

- A **Copy** action on every row of the ingresos and gastos lists, and a **Copy** button on the edit page of an
  ingreso and of a gasto. It opens the create page, `/ingresos/nuevo?copy=<id>` or `/gastos/nuevo?copy=<id>`,
  with the form prefilled from that entry. Nothing is saved until the user saves; the original is not touched.
- The source is loaded by its id through the selected entity's route, with the same loading, not-found (another
  entity's entry, a malformed id) and retry states as an edit page. A reload or a shared link works.
- The copy is a *new entry*, not an edit: it is created with the create request, so the backend's defaults
  and the create-only behaviour (number suggestion, contact link) apply.
- What a copy does not carry over:
  - an ingreso: the invoice number (the next number is suggested, as on any new ingreso), the issue date (today)
    and `issued_at` (never part of a form);
  - a gasto: the date (today) and the provider's invoice number (blank);
  - a gasto's amortization: the "amortized" choice starts off, as on any new gasto, and the user may turn it on.
  Everything else is copied, including notes, client address, the country, the category, the IVA and IRPF
  figures and the link to the contact.
- Opening a copy and leaving without typing asks no confirmation; the unsaved-changes guard counts only what the
  user changes, not what the copy filled in.
- "Today" is the local calendar date, not the UTC one.
- Not changed: contactos and bienes (no Copy there), the backend (no new endpoint or field), the Modelo reports,
  the libro registro, and the PDF.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-ledger-form-pages`: the Copy action on lists and edit pages, the `copy` query parameter on the create
  route and how the source is loaded, the guard's treatment of a copy, and the Spanish and English wording.
- `web-income-ledger`: which values a copied ingreso starts with and which it does not.
- `web-expense-ledger`: which values a copied gasto starts with and which it does not, and that amortization
  stays the user's choice.

## Impact

- Frontend only. `core/ledger-form-page.ts` (the row to load comes from `:id` or from `copy`),
  `core/ledger-table.ts` and its template (an opt-in `copy` output and row button), the two form pages and
  forms (`incomes/`, `expenses/`: a seed input beside `income` / `expense`), a date helper for today's local
  date in `core/dates.ts`, both i18n catalogues, and the specs of each.
- No backend, migration or generated API type changes.
- Docs: the roadmap item moves out of "Next up" and the AGENTS.md notes on the ledger form pages gain a
  paragraph when the change is archived.
