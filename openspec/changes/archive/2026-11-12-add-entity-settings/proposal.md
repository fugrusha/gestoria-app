# Proposal

## Why

Nothing in the UI can change a legal entity after it is created: the frontend has `create-entity` and the switcher, and `PATCH /entities/{id}` has no screen. A typo in a NIF is permanent, and the details an invoice needs (address, email, phone, IBAN) have nowhere to be entered, which blocks `add-invoice-pdf`. The entity delete endpoint exists but also has no screen, and it removes every ledger row with no undo, so it needs a deliberate confirmation if it is ever offered.

## What Changes

- A settings page for the selected entity, opened from a "Settings" item in the entity switcher menu (not a main nav item), under `EntityGate`. It edits:
  - identity: name, NIF (now editable), CNAE code, IAE epígrafe;
  - invoice details, all optional: address (free text, several lines), email, phone, IBAN.
- The IVA and IRPF regime fields stay out of the page: they are stored but nothing reads them, so offering them would imply a choice the Modelo computations ignore.
- Backend: `LegalEntity` gains `address`, `email`, `phone` and `iban` (nullable). The update schema gains `nif` and the new fields, and rejects an explicit `null` for `name` and `nif` with 422 (today a `PATCH {"name": null}` reaches the NOT NULL column and fails with a 500).
- Delete from the settings page, behind a typed confirmation: the dialog lists how many incomes, expenses, assets and contacts will go, and the Delete button stays disabled until the entity's name is typed. The counts come from a new `GET /entities/{id}/summary`, called when the dialog opens so they are current.
- After a delete the app leaves the settings page. With other entities left, one becomes selected; with none left, the existing "create your first entity" state appears.
- `EntityContext` gains update (replaces the entity in its list) and delete (removes it).

Not changed: the create-entity screen and its fields, the regime fields, NIF format validation (none exists on create either), entity-level data export or a soft-delete/undo.

## Capabilities

### New Capabilities
- `legal-entity`: what a legal entity stores and how it is changed or removed through the API: the invoice detail fields, the editable NIF, null rejection for required fields, the content-count summary and the cascading delete. The entity endpoints have no spec today.
- `web-entity-settings`: the settings page: editing identity and invoice details, the typed-name delete confirmation with counts, and where the user lands afterwards.

### Modified Capabilities
- `web-entity-context`: the context can update and remove an entity, the switcher menu links to settings, and deleting the selected entity falls back to another one or to the empty state.

## Impact

- Backend: `models/entity.py` (four columns, Alembic migration), `schemas/entity.py`, `api/v1/endpoints/entities.py` (update, summary), tests for entity update, null rejection, summary, and delete with ledger rows present.
- Frontend: a new `entities/entity-settings` page and its spec, the switcher menu item, `core/entity-context.ts` (update, delete), `app.routes.ts`, the regenerated `src/app/api/schema.ts`, both i18n catalogues, and a Spanish-language spec as the project requires.
- Docs: the CLAUDE.md frontend and multi-tenant paragraphs, and the roadmap's "Next up" list.
- Verification the tests cannot give: the test engine is SQLite without FK enforcement, so one delete of an entity that has an asset linked to a gasto must be tried against the Postgres container.
- Depends on nothing; `add-invoice-pdf` depends on this change for the issuer's address, email, phone and IBAN.
