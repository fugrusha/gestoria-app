# Tasks

## 1. Data model and migration

- [x] 1.1 Add the `InvoiceType` `StrEnum` (`F1`, `F2`) under `backend/app/core/`, nullable `invoice_number` (`String(50)`) and `provider_country` (`String(2)`) plus `invoice_type` (non-native `Enum`, NOT NULL, default `F1`, `server_default` `F1`) to `Expense` in `models/expense.py`, and nullable `activity_code` and `activity_type` (`String(5)`) to `LegalEntity` in `models/entity.py`; verify the models import and `make test-backend` still passes
- [x] 1.2 Autogenerate the Alembic revision, review it by hand (the `server_default`, the enum length, nothing else touched), then run `alembic upgrade head`, `alembic downgrade -1`, `alembic upgrade head` and `alembic check` against the Postgres container; verify all succeed and a gasto that existed before reads back as `F1` with no number or country

## 2. Backend gasto API

- [x] 2.1 Add the optional-short-text annotation (trimmed, maximum length checked after trimming, blank to `null`) beside `FreeText` in `schemas/types.py`, and use it for `invoice_number` (50) in `schemas/expense.py`; add `provider_country` (pattern `^[A-Z]{2}$`) and `invoice_type` to `ExpenseBase`, `ExpenseUpdate` and `ExpenseRead`, with `ExpenseUpdate` rejecting an explicit `null` invoice type with 422; verify with tests in `tests/test_expenses.py` for every scenario under "Expenses record an optional provider invoice number", "Expenses record an optional provider country" and "Expenses carry an invoice type", including a repeated number being accepted and that a 51-character number is a 422 with nothing stored
- [x] 2.2 Add the EU VAT-prefix check to expense create (model validator on `ExpenseCreate` using `vat_matches_country`) and to PATCH in `endpoints/expenses.py`, judged on the merged stored and sent values of `provider_country` and `provider_tax_id`, answering 422 with a message naming those fields; verify with tests for every scenario under "The provider VAT number matches the country of an EU provider", including both PATCH scenarios leaving the stored expense unchanged
- [x] 2.3 Add tests that none of the three fields moves a figure: change them on a gasto and verify Modelo 130, 303 and 390 totals and the gasto's amounts are identical before and after, and that a gasto created together with an asset still saves both with the new fields present (extend `tests/test_expenses.py` and `tests/test_asset_expense_link.py`); verify they pass under `make test-backend`

## 3. Backend entity API

- [x] 3.1 Add `activity_code` and `activity_type` (optional short text, maximum 5 characters, trimmed, blank to `null`) to `LegalEntityBase`, `LegalEntityUpdate` and the read schema in `schemas/entity.py`; verify with tests in `tests/test_entities.py` for every scenario under "An entity stores optional activity details", including that an update of only the activity code leaves every other field alone and a 6-character value is a 422
- [x] 3.2 Extend `tests/test_isolation.py` only if the entity routes it covers need the new fields in a payload; verify the whole backend suite passes with `make test-backend`

## 4. Generated API types

- [x] 4.1 With the backend running (`make db`, `make api`), run `npm run gen:api` and commit `frontend/src/app/api/schema.ts`; verify `invoiceTypeValues` is exported, the gasto and entity types carry the new fields, and `npm run build` compiles

## 5. Gasto dialog

- [x] 5.1 Add `INVOICE_TYPE_LABELS` to `core/labels.ts` and the Spanish and English strings for the invoice number, provider country (including its empty choice), invoice type and its two choices; verify `core/i18n-keys.spec.ts` passes with no key used but missing, none unused and no `.one` or `.other` key that is not a plural
- [x] 5.2 In `expenses/expense-dialog.ts` and `.html`, add `invoiceNumber`, `providerCountry` and `invoiceType` (preselected F1) to the form model and `initial()`, the country select built like the income dialog's (EU group, other group, empty option) with the VAT-prefix hint on the provider tax id, and send them: on create the number and country only when filled and the type always, on edit all three with an emptied number or country as `null`; verify with `expense-dialog.spec.ts` for every scenario under "A gasto records its provider invoice number, country and invoice type", including the request bodies and a mocked 422 keeping the dialog open
- [x] 5.3 Make `pick(contact)` also set `providerCountry` from `contact.country ?? ''`; verify with specs for the four scenarios under "Picking a contact fills the provider country" (answering the picker's `GET .../contacts` before `whenStable()`)
- [x] 5.4 Add a Spanish-language spec for the dialog's new labels, the country names and the two invoice type choices, and an edit spec that opens a gasto stored with F2 and a country; verify both pass under `make test-frontend`

## 6. Entity settings page

- [x] 6.1 Add the Spanish and English strings for the activity code and type and their hint, then add `activityCode` and `activityType` to `toModel`, the form and `changes()` in `entities/entity-settings.ts` and `.html` (optional, an emptied one sent as `null`); verify with `entity-settings.spec.ts` for the scenarios under "Activity details can be edited", including prefilled values, clearing, a blank field not blocking the save and a mocked 422 keeping the input
- [x] 6.2 Add a Spanish-language spec for the new labels and run `core/i18n-keys.spec.ts`; verify both pass

## 7. Documentation and final checks

- [x] 7.1 Update `CLAUDE.md` (the Legal entity paragraph for the two activity fields; a short note on the gasto's invoice number, provider country with the same VAT-prefix rule, and invoice type `F1`/`F2`; the Testing section if a spec now needs another request answered) and `ai-docs/roadmap.md` (record this change and that `add-libro-registro-export` follows); verify by re-reading each paragraph against the code
- [x] 7.2 Run `make test` and `openspec validate add-aeat-ledger-fields --strict`; verify both succeed
- [x] 7.3 With `make db`, `make api` and `make web` running on the Postgres container, create a gasto with a number, country IE, type F2 and an EU tax id, edit it to clear the number, set activity code and type on the entity settings page, and reload; verify every value persists or clears as expected and a mismatching VAT prefix is rejected with the message shown
- [x] 7.4 Check the gasto dialog and the settings page in a browser as `frontend/DESIGN.md` describes (narrow and wide widths, light and dark, Spanish and English); verify the new fields align with the existing grid, nothing overlaps, and the country select and invoice type are keyboard-reachable

## Workflow follow-up

- Archive the change once the review requirements are satisfied, then check that the four modified main specs under `openspec/specs/` contain the new requirements.
- `add-libro-registro-export` (not yet proposed) depends on this change for the provider invoice number and country, the invoice type and the activity details.
