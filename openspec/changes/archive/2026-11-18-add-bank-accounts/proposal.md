# Proposal

## Why

A legal entity holds one free-text IBAN, printed on every invoice it ever issued. A user with two bank accounts cannot choose which one an invoice asks to be paid into, and changing the IBAN silently rewrites the payment details of every invoice downloaded again. The roadmap's dashboard (invoiced per account) and tax reserve both need a real list of accounts first, and this is the smallest change that provides it.

## What Changes

- New **bank accounts** per legal entity: a list under `/entities/{id}/bank-accounts` with full CRUD. Each account has an IBAN and an optional label. Every account is in EUR, which is implicit and not stored.
- The IBAN is stored normalised (no spaces, upper case), checked with the mod-97 checksum **on the account**, and unique per entity (409 on a duplicate).
- An ingreso gets an optional `payment_iban`: its own copy of the chosen account's IBAN, with no pointer to the account. Renaming, editing or deleting an account never changes a past invoice (the copy-not-join rule of contacts). On the income the value is only normalised and length-checked, never checksummed, so a legacy value cannot block an unrelated edit.
- The invoice PDF prints the income's `payment_iban` (in groups of four) instead of the entity's IBAN; with none there is no payment section.
- The ingreso form offers a dropdown of the entity's accounts, plus a "no payment details" choice. It preselects only when the entity has exactly one account, there is no default-account flag, and a stored IBAN that matches no account is shown as its own option. A copy of an ingreso keeps the source's `payment_iban`.
- New screen "Cuentas bancarias" at `/cuentas`, in the Libros group of the navigation: a list with a dialog, like contactos and bienes, confirming before a delete.
- **BREAKING**: the entity's `iban` column, its API field and its field on the settings page are removed. The migration creates one account per entity that has an IBAN (spaces stripped, upper-cased, a failing checksum kept), sets `payment_iban` on all of that entity's incomes so a re-downloaded past invoice keeps its payment section, and drops the column. The downgrade copies the first account back.
- The entity summary and the delete-entity confirmation count bank accounts too (five counts instead of four); deleting an entity removes its accounts.

Out of scope: an account balance, the tax reserve flag, currencies, BIC/SWIFT, a default-account flag, an income-to-account pointer, recorded payments, and the dashboard grouping by IBAN. These stay in the roadmap's later items. The libro registro export and import do not read or write IBANs; imported incomes have no `payment_iban`.

## Capabilities

### New Capabilities
- `bank-accounts`: an entity's list of bank accounts (IBAN, optional label), their validation, uniqueness, isolation and lifecycle.
- `web-bank-accounts`: the Cuentas bancarias screen, its dialog, its navigation entry and its Spanish and English copy.

### Modified Capabilities
- `legal-entity`: the invoice details lose the IBAN; the summary and the deletion include bank accounts.
- `ledger-entries`: an income records an optional payment IBAN, a copy that does not follow the account.
- `invoice-pdf`: the payment section comes from the income's `payment_iban`, printed in groups of four.
- `web-entity-settings`: no IBAN field; the delete confirmation states five counts.
- `web-income-ledger`: the form chooses a payment account; a copied ingreso keeps the source's payment IBAN.

## Impact

- Backend: new model, schemas and `bank_accounts` endpoint module; `LegalEntity` (column removed, relationship added), `Income` (`payment_iban`), `app/services/invoice_pdf.py`, `app/core/formatting.py`, entity schemas and summary; one Alembic migration with a data step (checked on the Postgres container, since the SQLite tests do not enforce FKs). Tests of entities, invoice PDF and incomes change.
- Frontend: new `bank-accounts/` feature (data service, list, dialog), route and nav entry, the income form and its i18n keys (both catalogues), entity settings (field and keys removed), the delete-entity dialog and `EntityContext` summary type, regenerated `src/app/api/schema.ts`.
- Docs: `AGENTS.md` (legal entity, invoices, ledger screens paragraphs) and the roadmap status.
- No new dependencies.
