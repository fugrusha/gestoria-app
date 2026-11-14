# Proposal

## Why

The gasto category list claims to mirror ContaSimple's picklist but is 13 hand-made values, and incomes have no
classification at all. ContaSimple's real "type" is a PGC account (32 for gastos in group 6, 9 for ingresos in group 7).
Using those accounts lets the user match old and new records row by row, and gives the Phase 2 Libro Registro export a
stable key from which to derive AEAT's `G..` / `I..` concept codes. The app is not deployed anywhere, so replacing the
list now costs a schema tweak and no data conversion.

## What Changes

- **BREAKING** The gasto `category` values become the 32 ContaSimple gasto accounts (`600` ... `682`, as text such as
  `"623"`). The 13 old values are removed and are not converted: a database that holds gastos from before is recreated.
- Incomes gain a `category` holding one of the 9 ContaSimple ingreso accounts (`700` ... `769`). It is optional in the
  request and defaults to `705` (Prestación de servicios).
- Contacts keep `default_category` (now over the gasto accounts) and gain `default_income_category` (over the ingreso
  accounts); picking a contact fills the account on the matching kind of entry, like the other defaults.
- The amortization overlap rule moves from the single `amortizaciones` category to the accounts `680`, `681` and `682`:
  none of them can belong to a gasto that has an asset, and the amortized choice is not offered for them.
- The dropdowns show the accounts grouped under ContaSimple's headings (60 Compras, 62 Servicios exteriores, ...); the
  headings are not selectable. The gastos and ingresos lists show the code followed by the name, so they sort by code.
- Spanish and English names for every account and group; the code is always shown.
- Documentation (`CLAUDE.md`, roadmap) describes the accounts and drops the "ContaSimple codes as list columns" item.

Out of scope: the account-to-AEAT concept-code table (belongs to the Libro Registro export), importing ContaSimple's
data, relaxing the required invoice number for incomes that are not invoices (subvenciones, financial income), checks
that tie an account to an operation type or IVA rate, and any change to a Modelo figure.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ledger-entries`: the gasto category picklist becomes the 32 accounts; incomes record one of 9 income accounts.
- `contacts`: the default category uses the gasto accounts and a default income category is added.
- `web-expense-ledger`: grouped account picker, code and name in the list, amortized choice unavailable for 680-682,
  contact default fills the account.
- `web-income-ledger`: income account field in the create and edit dialogs, column in the list, contact default fills it.
- `web-contact-ledger`: the dialog offers both default account choices, grouped.
- `asset-purchase-link`: the "outside amortizaciones" eligibility rule is judged on accounts 680, 681 and 682.
- `web-asset-ledger`: the note about not duplicating amortization names those accounts.

## Impact

- Backend: `app/core/categories.py` (new `ExpenseCategory` members, new `IncomeCategory`, the amortization set),
  `models/income.py`, `models/contact.py`, `schemas/income.py` and `schemas/contact.py`, `api/deps.py` (the asset rule),
  one Alembic revision (income `category` NOT NULL with server default `705`, contact `default_income_category`;
  gasto and contact category columns are text and keep their shape).
- API: `Expense.category` values change (breaking), `Income.category` and `Contact.default_income_category` are new;
  `schema.ts` is regenerated and committed.
- Frontend: `core/labels.ts`, `core/i18n-es.ts` and `core/i18n-en.ts` (about 50 account keys plus 10 group keys per
  language), the expense, income and contact dialogs and lists, a shared grouped account select.
- Tests: backend and frontend specs that use the old category values, plus new ones for the income field, the contact
  default and the 68x rule.
- Docs: `CLAUDE.md`, `ai-docs/roadmap.md`.
