# Tasks

## 1. Data model and migration

- [x] 1.1 Add nullable `address` (`Text`), `email` (255), `phone` (32) and `iban` (34) to `LegalEntity` in `models/entity.py`; verify the models import and `make test-backend` still passes
- [x] 1.2 Create the Alembic revision for the four columns and run `alembic upgrade head`, `alembic downgrade -1`, `alembic upgrade head` and `alembic check` against the Postgres container; verify all succeed and an existing entity reads back with the four values empty

## 2. Backend entity API

- [x] 2.1 Add the four fields to `LegalEntityBase` (so create and read carry them, trimming surrounding whitespace) and add `nif` and the four fields to `LegalEntityUpdate`, with a validator that rejects an explicit null for `name` and `nif` with 422 while null still clears the optional fields; verify with tests in `tests/test_entities.py` for every scenario under "An entity stores optional invoice details", "An entity's identity can be corrected" and "Required identity fields cannot be cleared", including that a rejected null leaves the stored entity unchanged
- [x] 2.2 Add `GET /entities/{id}/summary` returning `income_count`, `expense_count`, `asset_count` and `contact_count` behind `get_owned_entity`; verify with tests for the three scenarios of "An entity reports what it contains" and a 404 for another user's entity
- [x] 2.3 Add tests for the ownership and delete requirements: another user's entity answers 404 on read, update, summary and delete (extend `tests/test_isolation.py`), deleting an entity removes its incomes, expenses, assets and contacts, spares the user's other entity, and succeeds for an entity with an asset linked to a gasto; verify all pass under `make test-backend`

## 3. Generated API types and entity context

- [x] 3.1 Run `npm run gen:api` with the backend running and commit `src/app/api/schema.ts`; verify the four fields, `nif` on the update type and the summary response appear and `npm run build` compiles
- [x] 3.2 Add `update(id, changes)` and `delete(id)` to `core/entity-context.ts` (update replaces the entity in the list the way `create` appends; delete removes it, relying on the existing selection fallback and remembered-id clearing) and a `summary(id)` request; verify with `core/entity-context.spec.ts` for the scenarios of "An edited entity is updated everywhere without a reload" and "A deleted entity leaves the list and the selection", including the empty state after deleting the last entity and that a reload does not remember the deleted id

## 4. Settings page

- [x] 4.1 Add the `ajustes` route under `EntityGate` and a Settings item in the entity switcher menu; verify with a switcher spec that the item navigates to the page and that a user with no entity sees the create-your-first-entity state instead
- [x] 4.2 Build the `entities/entity-settings` page: a Signal Form prefilled from the selected entity with name, NIF, CNAE, IAE, a multi-line address, email, phone and IBAN, name and NIF required, no regime fields, optional fields sent as null when emptied, the saved confirmation and the rejection message; add the Spanish and English strings; verify with `entity-settings.spec.ts` for the scenarios under "Identity and invoice details can be edited", "The IVA and IRPF regimes are not offered" and "The settings page is reached from the entity switcher", answering any request the page makes before `whenStable()`
- [x] 4.3 Add a Spanish-language spec for the page (labels, buttons, validation messages) and run `core/i18n-keys.spec.ts`; verify both pass, with no key used but missing, none unused and no `.one` or `.other` key that is not a plural

## 5. Delete confirmation

- [x] 5.1 Add the delete-entity dialog: fetches the summary when it opens, states the four counts and that it cannot be undone, enables Delete only while the trimmed typed text equals the entity's name exactly, keeps itself open with the failure on a rejected deletion, and closes on cancel; verify with a dialog spec for the six scenarios under "Deleting an entity needs a typed confirmation", including that the counts are requested at open and a different letter case keeps Delete disabled
- [x] 5.2 Wire the dialog to the page's Delete entity action and navigate to `gastos` after a successful delete (the empty state appears by itself when no entity remains); add both languages' strings; verify with page specs for "After a deletion the user lands on a usable screen" and a Spanish-language spec for the dialog

## 6. Documentation and final checks

- [x] 6.1 Update `AGENTS.md` (the multi-tenant paragraph for the new entity fields and the summary and delete behaviour, the frontend feature folders and the `EntityContext` description, the testing note about the dialog's summary request if a spec needs it) and move the entity items out of the "Next up" list in `ai-docs/roadmap.md`; verify by re-reading each paragraph against the code
- [x] 6.2 Run `make test` and `openspec validate add-entity-settings --strict`; verify both succeed
- [x] 6.3 With `make db`, `make api` and `make web` running, delete an entity that has a gasto, an asset linked to it, an income and a contact, on the real Postgres container; verify the delete succeeds, the counts shown in the confirmation matched, and the user lands on the other entity's gastos (SQLite tests cannot show an FK-order failure)
- [x] 6.4 Check the settings page in a browser as `frontend/DESIGN.md` describes (narrow and wide widths, light and dark, Spanish and English); verify the multi-line address field, the delete dialog and the buttons look right and are keyboard-reachable

## Workflow follow-up

- Archive the change once the review requirements are satisfied, then check that `openspec/specs/legal-entity/spec.md` and `openspec/specs/web-entity-settings/spec.md` exist with their Purpose filled in.
- `add-invoice-pdf` depends on this change for the issuer's address, email, phone and IBAN.
