# Tasks

## 1. Backend: contacts model and API

- [x] 1.1 Add the `Contact` model (`app/models/contact.py`: entity_id indexed, name, tax_id, country, the six nullable defaults, `TimestampMixin`), register it with `LegalEntity` (cascade delete) and generate the Alembic revision on top of `0c4027b765ce` (new table, plus nullable indexed `contact_id` FK `ON DELETE SET NULL` on `incomes` and `expenses`); verify `alembic upgrade head` and `alembic downgrade -1` both run against the Docker Postgres
- [x] 1.2 Add `app/schemas/contact.py` (`ContactCreate`, `ContactUpdate`, `ContactRead` with `income_count` and `expense_count`): name required and non-empty, country `^[A-Z]{2}$`, percentages 0 to 100, `OperationType` and `ExpenseCategory` for the default choices, and the `vat_matches_country` check on create; verify with schema-level unit tests for each 422 case in the contacts spec
- [x] 1.3 Add `app/api/v1/endpoints/contacts.py` with create, list, read, partial update (prefix rule judged on merged stored and patched values, as in `incomes.py`) and delete behind `get_owned_entity`, mounted at `/entities/{entity_id}/contacts`; counts come from correlated subqueries in the same query; verify with `tests/test_contacts.py` covering the lifecycle, optional-field clearing, defaults round-trip and the count scenarios
- [x] 1.4 Make delete clear `contact_id` on that entity's incomes and expenses explicitly before deleting the contact; verify with a test that a linked income and expense survive with every other value unchanged, a null link, and unchanged report totals
- [x] 1.5 Add tenant-isolation tests for contacts (other user's entity 404, no token 401, contact id through the wrong entity's path 404, including an entity the same user also owns), following `tests/test_entities.py`

## 2. Backend: links from incomes and expenses

- [x] 2.1 Add nullable `contact_id` to the `Income` and `Expense` models and to their create, update and read schemas; verify entries created without it return `contact_id: null` and existing income and expense tests still pass unchanged
- [x] 2.2 Validate `contact_id` on create and PATCH (present and non-null must be a contact of the same entity, else 422 and nothing stored) in the income and expense endpoints through one shared helper; verify with tests for same-entity link, link cleared by null patch, link changed by patch, another entity's contact (including one owned by the same user) and an unknown id
- [x] 2.3 Add tests proving a linked entry keeps its own values: renaming a contact or changing its tax id leaves the income unchanged and the Modelo 349 report grouping unchanged; a contact's country and tax id are not applied to the entry's own validation
- [x] 2.4 Run the whole backend suite (`make test-backend`) and verify it passes

## 3. Frontend: API types and contacts data

- [x] 3.1 With the backend running, run `npm run gen:api` and commit the regenerated `src/app/api/schema.ts`; verify it exports the contact types, `contact_id` on incomes and expenses, and the value lists the dialogs use
- [x] 3.2 Add `contacts/contacts-data.ts` (`ContactsData extends CrudData`, path `contacts`, with the `Contact`, `ContactInput` and `ContactChanges` types) and `contacts-data.spec.ts`; verify the spec asserts the URLs and that percentages are sent as strings
- [x] 3.3 Add the contact i18n keys to `core/i18n-es.ts` and `core/i18n-en.ts` (screen, columns, dialog, errors, delete warning with `.one` / `.other` plurals); verify `core/i18n-keys.spec.ts` passes and the English file compiles against the Spanish one

## 4. Frontend: Contactos screen

- [x] 4.1 Add `contacts/contact-list.ts` and template over `LedgerTable` (columns name, tax id, country by name, linked ingresos, linked gastos; filter on name and tax id; default sort by name), route `contactos` and a nav entry beside ingresos and gastos; verify with `contact-list.spec.ts` for the list, empty, loading, error and filter states and `app.routes.spec.ts` for the guarded route
- [x] 4.2 Build the delete message from the row: "linked to N ingresos and M gastos, they keep their values but lose the link" when either count is above zero, a plain confirmation otherwise; verify with a spec for both messages, cancel leaving the row, and a failed delete leaving the row with the failure shown
- [x] 4.3 Add `contacts/contact-dialog.ts` and template (name, tax id with the EU prefix hint, country select with EU members first, default IVA rate, operation type, IRPF rate, description, category and deductible percentage, every default optional with an empty choice); create sends only filled fields, edit sends every field with emptied optional ones as null; verify with `contact-dialog.spec.ts` for create with name only, create with defaults, pre-filled edit, clearing a field, missing name and a 422 keeping the form open
- [x] 4.4 Add Spanish-language specs for the contacts list and dialog (language key removed from `localStorage`), asserting Spanish copy; verify they pass alongside the English ones

## 5. Frontend: contact picker in the create dialogs

- [x] 5.1 Add the "Contacto" autocomplete to `income-dialog` (create only, not edit): filter by typed text over the entity's contacts, picking replaces client name, country and tax id and fills IVA rate, operation type, IRPF rate and description only where the contact has a default, clearing the picker unlinks without clearing the fields, and `contact_id` is sent on create; verify with `income-dialog.spec.ts` for each scenario in the web-income-ledger delta, including no contacts, a contact without defaults, an edited pre-filled field and a second pick
- [x] 5.2 Add the same picker to `expense-dialog` (create only), filling provider name and tax id and the category, IVA rate, deductible percentage, operation type and description defaults, and sending `contact_id`; verify with `expense-dialog.spec.ts` for the scenarios in the web-expense-ledger delta
- [x] 5.3 Verify an edit of a linked income or expense keeps its link and shows no picker, and that the existing dialog specs still pass unchanged

## 6. Docs and final checks

- [x] 6.1 Update `CLAUDE.md` (architecture: contacts, snapshot-plus-link semantics, delete behaviour, frontend feature folder and the `contactos` screen) and `ai-docs/roadmap.md`; verify by reading both against the implemented behaviour
- [ ] 6.2 Run `make test` and `npm run build`, then do a manual pass with `make api` and `make web`: create an EU client contact with defaults, create an income from it and confirm it appears on Modelo 349, create a gasto from a supplier contact, then delete a linked contact and confirm the warning and that both entries are intact
- [x] 6.3 Run `openspec validate add-contacts --strict` and verify it passes

## Workflow follow-up

- Archive the change after review, then confirm the main specs now include `contacts` and `web-contact-ledger`.
