# Tasks

## 1. Backend: accounts, models and schemas

- [x] 1.1 In `backend/app/core/categories.py` replace the `ExpenseCategory` members with the 32 gasto accounts (`A600` ... `A682`, values `"600"` ... `"682"`), add `IncomeCategory` with the 9 ingreso accounts, and add `AMORTIZATION_CATEGORIES = {A680, A681, A682}`. Verify with a new test that lists both enums' values exactly as in the specs and that the amortization set equals the gasto codes starting with `68`.
- [x] 1.2 Add `Income.category` (NOT NULL, default `IncomeCategory.A705`) and `Contact.default_income_category` (nullable); store values, not names, on the new and the two existing category columns (`values_callable`, length 4 on the new ones). Verify `pytest` model tests create the schema on SQLite and a round trip returns `"705"` and `"623"`.
- [x] 1.3 Update `schemas/income.py` (create default `705`, patch optional) and `schemas/contact.py` (`default_income_category` on create, patch and read). Verify in `tests/test_incomes.py` and `tests/test_contacts.py`: default 705, stored value kept, a gasto account on an income is 422, an unknown account is 422, patch keeps or changes it, contact default income category round trips, a bad one is 422.
- [x] 1.4 Change `ensure_expense_can_have_asset` in `api/deps.py` to reject `AMORTIZATION_CATEGORIES` and reword its 422 message. Verify in `tests/test_asset_expense_link.py` that 680, 681 and 682 are rejected on create, on the nested create and on a patch of a gasto that has an asset, and that 6293 is accepted.
- [x] 1.5 Sweep the backend tests that use the old category names (`test_contacts.py`, `test_reports.py`, `test_asset_expense_link.py`, `test_modelo_130.py`, plus any helper in `conftest.py`) to account values, add a test that old names such as `material_oficina` are 422, and add one that two incomes differing only in category give identical report figures. Verify `make test-backend` passes.
- [x] 1.6 Write the Alembic revision on top of the current head: guard that stops with a message if any `expenses.category` or `contacts.default_category` is outside the new set, add `incomes.category` (server default `'705'`) and `contacts.default_income_category`, downgrade drops both. Verify by hand against `alembic revision --autogenerate`, then run upgrade, downgrade, upgrade and `alembic check` on the Postgres container, and confirm the guard message on a database that still holds an old gasto category.

## 2. API types

- [x] 2.1 With the backend running, run `npm run gen:api` and commit the regenerated `frontend/src/app/api/schema.ts`. Verify it exports `expenseCategoryValues` with the 32 codes and `incomeCategoryValues` with the 9, and that `frontend/src/app/api/schema.spec.ts` is updated and passes.

## 3. Frontend: account helper and translations

- [x] 3.1 Add the shared account helper (`frontend/src/app/core/accounts.ts`): `accountLabel` composing `code. name` through the i18n key `category.<code>`, a grouping function that groups a generated value list by the first two digits in order with a heading key `category.group.<prefix>`, and the typed `AMORTIZATION_CATEGORIES` set. Replace `CATEGORY_LABELS` in `core/labels.ts`. Verify with a spec that 6291 lands in group 62 and 7098 in 70, that the grouping keeps code order, and that the amortization set equals the generated codes starting with `68`.
- [x] 3.2 Replace the 13 `category.*` keys in `core/i18n-es.ts` with 41 account keys (ContaSimple's names verbatim) and 10 group keys, and add the same keys with English names to `core/i18n-en.ts`. Verify `core/i18n-keys.spec.ts` passes (no missing, unused or plural-malformed keys) and `npm run build` type-checks.

## 4. Frontend: gastos

- [x] 4.1 Update the expense dialog and list: grouped `mat-select` for the category (`mat-optgroup` per heading), the list column as `code. name`, and `categoryAllowsAsset` reading `AMORTIZATION_CATEGORIES`. Update `expense-dialog.spec.ts`, `expense-list.spec.ts` and `expenses-data.spec.ts`. Verify the specs cover: 32 options under headings 60, 62, 63, 64, 66 and 68 with a heading not selectable, Spanish and English names, row text `6294. Material Informático`, amortized choice available for 6293 and not for 680, 681 or 682, and the choice cleared when the category changes to 681.

## 5. Frontend: ingresos

- [x] 5.1 Add the category field to the income create and edit dialogs (grouped select, preselected `705` on create, stored value on edit) and a category column to the incomes list. Verify in the income dialog and list specs: 9 options under headings 70, 74, 75 and 76, `705` preselected, the request carries the chosen category, edit shows and saves a changed one, Spanish and English names, and the pinned-date and picker answers the specs already need still apply.
- [x] 5.2 Fill the income category from a picked contact's `default_income_category` only when it has one. Verify with specs that a contact with 7098 sets it, and one without defaults keeps `705`.

## 6. Frontend: contactos

- [x] 6.1 Add the default income category select beside the default category in the contact dialog (grouped, with the "no default" option) and send and show both. Verify in `contact-dialog.spec.ts`: 32 and 9 options respectively, create with 623 and 705 sends both, edit of a contact with 628 and 740 shows both, an empty choice sends no default, and the picker's gasto-side fill (`expense-dialog.ts`) still uses `default_category`.

## 7. Documentation and notes

- [x] 7.1 Reword the bienes note (`assets` i18n keys in both catalogues) to name the amortization accounts 680, 681 and 682, and the expense dialog's `expenses.amortize.unavailableCategory` text the same way. Verify the asset and expense specs that read these strings pass.
- [x] 7.2 Update `CLAUDE.md` (the "Expense categories" and Contacts paragraphs: accounts replace the picklist, income accounts, the 68x rule, no AEAT mapping yet) and `ai-docs/roadmap.md` (drop the "ContaSimple codes as list columns" item, note the accounts and that the AEAT code table belongs to the export). Verify no remaining text in either file refers to the 13 old category names or to the `amortizaciones` category.

## 8. Integration checks

- [x] 8.1 Run `make test` and `openspec validate use-contasimple-accounts --strict`. Verify both are clean.
- [x] 8.2 On a recreated local database, with `make api` and `make web` running, use the Playwright recipe in `frontend/DESIGN.md` to create a gasto in 6294, an income left at 705 and one in 7098, and a contact with both defaults, in Spanish and English at a narrow and a wide width. Verify the dropdowns show grouped headings, the lists show `code. name`, and a gasto in 681 offers no amortized choice.

## Workflow follow-up

- Archive the change after review so the seven delta specs merge into the main specs.
