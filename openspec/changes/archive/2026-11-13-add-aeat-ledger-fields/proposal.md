# Proposal

## Why

The roadmap's next big step is to generate AEAT's Libro Registro Excel (the file the Pre303/Pre130 "importar libro de
registro" button reads), so a quarter's modelos fill themselves instead of being typed box by box. A real file exported
from ContaSimple and accepted by that import shows what a row needs. Comparing it with our ledgers, the incomes already
hold nearly everything (invoice number, client tax id and country), but a gasto does not: it has no provider invoice
number, no provider country and no invoice type, and the legal entity has no activity details (the `Actividad` columns
of every row). None of these can be defaulted or derived, so they have to be stored before the export is worth building.
They are also useful on their own: a gasto should carry the provider's invoice number, and a provider's country is what
tells a Spanish supplier from a US or EU one.

## What Changes

- A gasto gets three new fields:
  - `invoice_number`, optional text, the provider's own number for the invoice (trimmed, blank stored as empty).
  - `provider_country`, optional ISO 3166-1 alpha-2 code, validated like an income's `client_country`, including the
    rule that an EU provider's VAT number must start with that country's prefix.
  - `invoice_type`, `F1` (full invoice) or `F2` (simplified), defaulting to `F1`. Existing gastos become `F1`.
- A legal entity gets two optional fields describing its economic activity, `activity_code` and `activity_type`, edited
  on the settings page next to the IAE epígrafe. Nothing validates them against AEAT's lists yet, since the file the
  export copies from carries no list; they are short free text.
- The gasto dialog offers the three new fields; the country select is the same one the ingreso and contacto dialogs
  already have (EU first, VAT-prefix hint). Picking a contact when creating a gasto also fills the provider country.
- The entity settings page offers the two activity fields.
- Incomes need no new stored field. What the sheet wants beyond what they hold (invoice type `F1`, concept `I01`, the
  NIF type, the calificación) is derived by the export in the follow-up change.
- No report, amount or Modelo figure changes. Existing rows keep working: new gasto fields read as empty (invoice
  type `F1`).

Out of scope, listed so they are not mistaken for omissions: IRPF retention on gastos, rectifying invoices
(`R1`–`R5`) and the exemption cause of an exempt income. The export itself is the next change,
`add-libro-registro-export`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ledger-entries`: expenses record an optional invoice number, an optional provider country with the EU VAT-prefix
  rule, and an invoice type.
- `legal-entity`: an entity stores optional activity code and activity type.
- `web-expense-ledger`: the gasto dialog captures the three new fields, and picking a contact fills the provider
  country.
- `web-entity-settings`: the settings page edits the two activity fields.

## Impact

- Backend: `app/models/expense.py`, `app/models/entity.py`, `app/schemas/expense.py`, `app/schemas/entity.py`, the
  expense endpoint (merged-value country check on PATCH), a new Alembic migration, a new `StrEnum` for the invoice type
  beside `app/core/categories.py`, and tests.
- Frontend: regenerated `src/app/api/schema.ts`, `expenses/expense-dialog.*`, `entities/entity-settings.*`, the entity
  and expense types, `core/i18n-es.ts` and `core/i18n-en.ts`, and their specs.
- Docs: `AGENTS.md` (expense and entity descriptions) and `ai-docs/roadmap.md`.
- No new dependency and no change to the public shape of existing fields.
