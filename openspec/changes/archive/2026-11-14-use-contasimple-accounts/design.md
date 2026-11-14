# Design

## Context

See `proposal.md` for the motivation. Today `ExpenseCategory` (`app/core/categories.py`) is a 13-member `StrEnum`
stored as a non-native `Enum` column on `expenses` and `contacts`, exposed through OpenAPI so `npm run gen:api` emits
`expenseCategoryValues`, which the expense and contact dialogs iterate. Nothing computes from it except one rule in
`api/deps.py` (`ensure_expense_can_have_asset` rejects `AMORTIZACIONES`) and its frontend mirror
(`categoryAllowsAsset`). Incomes have no category. Labels are flat i18n keys (`category.<value>`) looked up through
`CATEGORY_LABELS` in `core/labels.ts`. Nothing is deployed, so the only existing data is the developer's local
database.

The AEAT sample workbook (`ai-docs/excel-examples/`) classifies rows with AEAT's own `G..` / `I..` concept codes, not
PGC accounts, so it cannot seed this change; it only confirms that a later export has to translate account to AEAT
code.

## Goals / Non-Goals

**Goals:**
- One classifier per ledger row, equal to what ContaSimple shows, so a row can be matched by code.
- Adding an account later is one enum member plus two translations, with no hand-maintained list in the frontend.
- The double-deduction guard for amortization keeps working under the new codes.

**Non-Goals:**
- No account-to-AEAT concept table (the Libro Registro export owns it), no ContaSimple import, no checks that tie an
  account to an operation type or IVA rate, no change to any Modelo.

## Decisions

**1. Replace the enum's members; keep the field name `category`.** `ExpenseCategory` gets 32 members named by account
(`A600` ... `A682`) with the account number as the value (`"623"`). The number is the identity, so a descriptive Python
name would only drift from ContaSimple's wording. `Expense.category`, `Contact.default_category` and the API field
names stay, so the change is a value-set swap without renames across schemas, services and frontend. Alternatives:
keeping the 13 and adding an account column (two classifiers per row, drift), or deriving the account from the
category (lossy, cannot be matched).

**2. A separate `IncomeCategory` enum (9 members) rather than one `Account` enum.** Two OpenAPI schemas give two
generated value lists (`expenseCategoryValues`, `incomeCategoryValues`), and the backend rejects a gasto account on an
income and the reverse (a spec scenario). `Income.category` is NOT NULL with a request default of `705`, the way
`operation_type` defaults; `Contact.default_income_category` is nullable (no preference) next to the existing
`default_category`.

**3. Store the account number, not the member name.** The new and the changed columns use `Enum(..., native_enum=False,
values_callable=...)`, so the column holds `"623"`. This departs from the other enums (they store member names) on
purpose: a person or the future export reading the table sees account numbers, and the migration's server default can
be a plain `'705'`. Length 4 for the new columns; the existing 50-character gasto and contact columns keep their shape
(text, no CHECK constraint, so no schema change there).

**4. The amortization rule is a set in `categories.py`.** `AMORTIZATION_CATEGORIES = {A680, A681, A682}`, used by
`ensure_expense_can_have_asset` and its 422 message. The frontend keeps one typed set (`ReadonlySet<ExpenseCategory>`,
so removing a code from the generated type fails the build) read by `categoryAllowsAsset`. A test on each side asserts
the set is exactly the codes that start with `68`, so the two cannot drift silently from the group.

**5. Groups come from the code, not from a table.** A heading is the first two digits of the code (`6291` is in `62`,
`7098` in `70`); this holds for every one of the 41 accounts. A small helper groups the generated value list in order,
and group names are i18n keys (`category.group.62`). Nothing about groups is stored or generated, so a new account
lands in its group automatically.

**6. Shared grouping helper, not a shared select component.** Four selects (gasto, income, two in the contact dialog)
need the same markup. A custom control would have to implement the Signal Forms value-control contract for little
gain, so each template keeps its own `mat-select` and loops over `mat-optgroup`s from the shared helper. `mat-optgroup`
headings are not selectable, which is the required behaviour. The contact dialog keeps its leading "no default" option.

**7. Labels: code from the value, name from the catalogue.** The catalogue holds only the name (`category.623`), the UI
composes `623. Name` through one helper used by dropdowns and list rows, so the code is always visible and the lists
sort by code (a label starting with the code orders `623` before `6231` before `624`). The key is built with the
literal prefix `category.` plus the code and typed as a template-literal key type, so a missing key fails the build and
`i18n-keys.spec.ts` still sees the keys. Spanish names are ContaSimple's, verbatim including their parentheses; English
names are translations of them. `CATEGORY_LABELS` is replaced by that helper, and the old 13 `category.*` keys are
removed.

**8. Income dialog preselects `705`.** Unlike the optional operation type, an account is always filled on screen, so the
request always carries it; the backend default exists for API clients. A picked contact overwrites it only when it has
a `default_income_category`. The edit dialog shows and saves the stored value. The PDF does not print it.

**9. One Alembic revision with a guard.** It adds `incomes.category` (NOT NULL, server default `'705'`, so existing
incomes get the default) and `contacts.default_income_category`. Before that, `upgrade()` stops with a message if any
`expenses.category` or `contacts.default_category` holds a value outside the new set, the way the invoice-number
migration stops on duplicates, because those rows would otherwise fail to load at runtime. No conversion is attempted
(nothing is deployed); the remedy is to recreate the local database. Downgrade drops the two new columns. The revision is
checked by hand against autogenerate and run through upgrade, downgrade, upgrade and `alembic check` on Postgres, since
the SQLite tests build the schema from the models.

## Risks / Trade-offs

- **[A local database with gastos fails to migrate]** → the guard says so up front; recreate it (`make db` on a fresh
  volume, then `make migrate`).
- **[41 English translations of PGC names]** → they are labels next to an always-visible code; reviewed in the diff and
  cheap to change, no behaviour depends on them.
- **[Accounts for non-invoice income (740, 746, 747, 769) sit under a required, unique invoice number]** → accepted for
  now (proposal non-goal); revisit if the user starts recording subsidies or interest.
- **[A gasto can still be filed directly under 680-682]** → same as the old `amortizaciones` category; the bienes screen
  note about double deduction stays and names the three accounts.
- **[The 13 old names disappear from the API]** → breaking, but there are no other consumers and no deployment.

## Migration Plan

1. Land the backend change with its revision and regenerate `schema.ts` against a running backend.
2. Update the frontend and the specs that use the old values.
3. On the developer machine, recreate the database and run migrations. No rollback beyond the downgrade, since no
   environment holds data.
