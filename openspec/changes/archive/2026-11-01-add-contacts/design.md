# Design

## Context

Today an income stores `client_name`, `client_tax_id`, `client_country` and an expense stores `provider_name`, `provider_tax_id` directly on the row, so every entry retypes the counterparty. Modelo 349 groups incomes by the tax id and country stored on each row, and the API already refuses a tax id whose VAT prefix disagrees with the country (`vat_matches_country`, `app/core/eu.py`). Entity-scoped routes sit under `/entities/{entity_id}/...` behind `get_owned_entity`, ledger screens are config over `LedgerTable` and `CrudData`, and backend tests run on in-memory SQLite, which does not enforce foreign keys unless asked. See proposal.md for motivation and scope; the specs hold the requirements.

## Goals / Non-Goals

**Goals:**
- Pick a saved contact in the create dialogs and have identity and defaults filled in, visibly and editably.
- Keep recorded entries immutable with respect to later contact edits and deletions.
- Reuse the existing tenancy chokepoint, validation rule and shared screen pieces rather than add parallel mechanisms.

**Non-Goals:**
- No change to report computation; Modelo 349 and the rest keep reading values stored on the entry.
- No uniqueness rule on contacts, and no merge or de-duplication tooling.
- No role flag (client / proveedor) on a contact; the picker shows every contact in both dialogs.

## Decisions

**1. One `contacts` table per legal entity, serving both roles.** A client and a proveedor have identical identity fields, and a counterparty can be both. Alternatives: separate `clients` and `suppliers` tables (duplicated model, API, screen and tests; a company on both sides would exist twice) or one table with a role flag (extra field and filtering for a distinction nothing needs yet). Contacts belong to the entity, not the user, matching the isolation unit used by every other ledger; the cost is re-entering a shared contact under a second entity, which is acceptable for this tool. Name is required, no uniqueness constraint (two different "Amazon" legal entities can exist).

**2. Snapshot on selection; the entry keeps its own values plus a nullable `contact_id`.** Picking copies values into the form and the row stores them as today. Alternative: drop `client_*` / `provider_*` and join live. Rejected because a filed invoice must not change when a contact is renamed or its NIF corrected, and Modelo 349 groups by the stored tax id and country. The link exists only for navigation, counts and the delete warning. Consequence: the API for incomes and expenses stays additive (`contact_id` optional), and validation of an entry never reads its contact.

**3. Flat nullable default columns on the contact.** `default_iva_rate`, `default_operation_type`, `default_irpf_rate`, `default_description`, `default_category`, `default_deductible_percentage`, all nullable, where null means "no opinion, use the system default". The income dialog reads IVA, operation type, IRPF and description; the expense dialog reads category, IVA, deductible percentage, operation type and description. Alternative: separate client-defaults and supplier-defaults sets, which doubles the contact form for a rare case (one counterparty on both sides with different IVA treatment); in that case the user adjusts the visible field. Defaults reuse the existing types: `OperationType`, `ExpenseCategory` (so the fixed picklist applies) and decimal percentages in 0 to 100 with the same exact-decimal handling as the entries.

**4. Contact validation mirrors the income rule.** Country is `^[A-Z]{2}$` and the tax-id prefix check calls the same `vat_matches_country`, judged on merged stored and patched values on PATCH, exactly like incomes. A tax id the contact accepts therefore cannot be rejected when it is copied into an income. The frontend's `EU_VAT_PREFIX` stays the single hint source.

**5. `contact_id` is validated against the request's entity, answering 422.** On income and expense create and on PATCH when `contact_id` is present and non-null, the contact must exist with the same `entity_id`; otherwise 422 and nothing is stored. A contact id is only known to a user who read it from that entity, so 404-style hiding adds nothing here, and 422 reads as a bad field, consistent with other invalid references. Alternative: let the foreign key fail, which would surface as a 500 and would not catch another entity's contact at all.

**6. Usage counts are computed in the read query, not stored.** `ContactRead` carries `income_count` and `expense_count`, produced by correlated count subqueries in the same SELECT (no N+1). Alternatives: a separate usage endpoint (an extra request and a stale-vs-confirm race for no gain) or denormalised counters (drift risk). The frontend builds the delete confirmation from the row it already has through `LedgerTable`'s `deleteMessage`, so `LedgerTable` needs no change. A count may be stale if another session links an entry meanwhile; deletion is non-destructive, so that is harmless.

**7. Deleting a contact nulls the links explicitly, then deletes.** The FK is declared `ON DELETE SET NULL`, and the delete endpoint also runs an explicit `UPDATE ... SET contact_id = NULL` for that entity's incomes and expenses before deleting. Reason: the SQLite test engine does not enforce FKs, so relying on the database alone would leave the behaviour untested and engine-dependent. Alternative: enabling `PRAGMA foreign_keys=ON` in the test engine; that would also work but changes global test behaviour for a single feature, and the explicit update documents the intent in code. Deletion is never blocked (user decision: warn, not block).

**8. The picker is a separate "Contacto" field, create dialogs only, and the form fields stay the source of truth.** A `mat-autocomplete` over the entity's contacts (an `httpResource` from the contacts data service, keyed on the entity) filters by typed text. Picking sets form values: identity fields are replaced (a contact without a tax id clears the tax id field, since identity belongs to the contact); defaults are written only where the contact has one, so a contact without defaults leaves the user's values and the backend's defaults untouched. The chosen contact id is held beside the form model and sent as `contact_id`; clearing the picker removes the link without clearing the filled fields. Editing a field after picking keeps the link: the entry's own values win, and the link is only a pointer. The edit dialogs do not show the picker, so editing never overwrites recorded values, and an edit sends no `contact_id` change so an existing link stays. Alternative: turn the client-name field itself into the autocomplete, which fuses "search the address book" with "type a one-off name" and makes the link ambiguous when the user retypes the name.

**9. Contactos screen is config over the shared pieces.** `ContactsData extends CrudData` (path `contacts`), a `ContactList` page over `LedgerTable` with columns name, tax id, country (name via `core/countries.ts`) and the two counts, and a dedicated `ContactDialog` like the other ledgers (dialogs deliberately not abstracted). Route and nav entry `contactos` sit beside ingresos and gastos behind the same gate. All strings go in `i18n-es.ts` and `i18n-en.ts`; fiscal terms stay Spanish. Request types come from the regenerated `schema.ts`, with the default category and operation-type choices from its exported value lists, and money-like fields stay strings via `core/money.ts`.

## Risks / Trade-offs

- [Stale pre-fill when picking twice: a second contact without an IVA default leaves the first contact's default in the field] → The fields are visible and editable before saving; the user can correct them. Tracking which fields a pick wrote was judged not worth the complexity.
- [Link and values diverge: a linked entry's name can be edited to something else, or its contact renamed] → Intended (decision 2); the screen only claims "linked", never "same name".
- [Counts are text columns in `LedgerTable`, so sorting them orders "10" before "2"] → Accept for v1, or pad/avoid sorting on those columns during implementation; counts are informational.
- [An explicit nulling update plus the FK duplicates intent] → Deliberate; a test asserts entries survive deletion with the link cleared on SQLite.
- [Two engines for the new FK and `SET NULL`] → The migration is exercised against Postgres through `alembic upgrade head` during manual verification; tests cover the application behaviour.

## Migration Plan

One Alembic revision on top of `0c4027b765ce`: create `contacts` with an index on `entity_id`, add nullable `contact_id` (FK to `contacts.id`, `ON DELETE SET NULL`, indexed) to `incomes` and `expenses`. No backfill: there is no existing data, and existing rows simply have a null link. Rollback is the downgrade, which drops the two columns and the table; no recorded value is lost because entries keep their own counterparty fields. After the backend change, run `npm run gen:api` with the API running and commit the updated `schema.ts`.

## Open Questions

- Whether the contacts list should offer its own count sorting beyond plain text; deferrable, as it changes no requirement.
