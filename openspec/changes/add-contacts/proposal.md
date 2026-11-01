# Proposal

## Why

Every income and gasto makes the user retype the counterparty: client name, tax id and country on an ingreso, provider name and tax id on a gasto, plus the same IVA, IRPF, operation type and category choices each time. The same few clients and proveedores recur, so most of this typing is repeated work. A saved contact that fills these in when picked makes entering data much faster and keeps the details consistent, which also keeps Modelo 349 grouping by tax id and country stable.

## What Changes

- Add a **Contact** per legal entity: name, optional tax id and country, and optional defaults (IVA rate, operation type, IRPF withholding rate, description, expense category, deductible percentage). One contact serves as a client for ingresos and as a proveedor for gastos.
- Add contacts API under `/entities/{entity_id}/contacts` (create, list, read, partial update, delete), scoped to the owned entity like every other ledger. A contact's tax id must match its country's VAT prefix, as for incomes.
- Contact reads include `income_count` and `expense_count`, the number of ingresos and gastos linked to it.
- Incomes and expenses gain an optional `contact_id` link. They **keep** their own `client_*` / `provider_*` values: picking a contact copies values into the row, so later edits to a contact never change what was already recorded or filed.
- Deleting a contact is allowed even when linked; the linked ingresos and gastos keep all their values and lose only the link. The screen warns, with the counts, before deleting.
- Add a **Contactos** screen (list with filter and sort, create/edit dialog, delete with usage warning) built on the shared ledger pieces, with a main navigation entry.
- Add a contact picker to the income and gasto create dialogs: choosing a contact fills the identity fields and any defaults the contact has; every filled field stays visible and editable.
- No data migration of existing rows: there is no existing data to backfill.

Out of scope: saving a new contact from inside the income/gasto dialogs, applying a contact's defaults when editing an existing row, a country on gastos, VIES checks.

## Capabilities

### New Capabilities
- `contacts`: the per-entity contact records, their defaults and validation, usage counts, delete behaviour, and tenant isolation, served by the backend.
- `web-contact-ledger`: the Contactos screen in the browser: list, create, edit, delete with usage warning, and navigation.

### Modified Capabilities
- `ledger-entries`: incomes and expenses can carry an optional link to a contact of the same entity, which is returned on read and cleared when the contact is deleted.
- `web-income-ledger`: the create dialog offers a contact picker that fills client fields and defaults.
- `web-expense-ledger`: the create dialog offers a contact picker that fills provider fields and defaults.

## Impact

- **Backend**: new `Contact` model, schema, endpoint module and Alembic migration (new `contacts` table; nullable `contact_id` on `incomes` and `expenses`); `Income`/`Expense` models and schemas gain `contact_id`; delete service nulls links explicitly so it behaves the same on SQLite tests and Postgres.
- **Frontend**: new `contacts/` feature (data service on `CrudData`, list on `LedgerTable`, dialog), route and nav entry, picker in `income-dialog` and `expense-dialog`, new i18n keys in `i18n-es.ts` and `i18n-en.ts`, regenerated `src/app/api/schema.ts`, English and Spanish specs.
- **APIs**: additive only; existing income and expense requests and responses keep working (`contact_id` is optional).
- **Reports**: unchanged; Modelo 349 keeps reading the values stored on each income.
