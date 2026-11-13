# Design

## Context

See `proposal.md` for why. Current state that shapes the approach:

- `Income` already has `invoice_number`, `client_tax_id`, `client_country` (pattern `^[A-Z]{2}$` plus the EU VAT-prefix rule
  via `vat_matches_country`, checked on create by a model validator and on PATCH against the merged stored values in the
  endpoint). `Contact.country` has the same rule. `Expense` has none of this: `provider_tax_id` is free text and nothing
  says where the provider is.
- Optional free text is trimmed and a blank becomes `null` through `FreeText` (`schemas/types.py`). Fixed choices are
  `StrEnum`s stored with `Enum(..., native_enum=False)`, where a column added to a table with rows gets a
  `server_default` (see the amortization method).
- Frontend dialogs are deliberately not abstracted: each owns its form model. The income and contact dialogs already
  carry the country select, built from `core/countries.ts` (`countryOptions`, `vatPrefix`). Enum dropdowns read their
  values from the generated `api/schema.ts`, and their labels from maps in `core/labels.ts`.
- The Libro Registro sheet rows the export will fill are described in the follow-up change; this change only stores what
  cannot be derived.

## Goals / Non-Goals

**Goals:**
- Store the gasto fields and entity activity fields with the same validation habits the app already has (trim, blank to
  null, 422 on malformed input, merged-value checks on PATCH).
- Leave every existing row valid and every report figure unchanged.
- Keep the follow-up export free of guessing: a stored value is either present or `null`, never inferred in the
  migration.

**Non-Goals:**
- No backfill of `provider_country` from the tax id, and no tax-id-based inference at all in this change.
- No AEAT code-list validation of `activity_code` / `activity_type`; no other new income columns.
- No change to the gastos list columns, the reports, or the contact model.
- No refactor of the three copies of the country/VAT check into one helper.

## Decisions

**1. Gastos get columns; incomes get none.** The export derives everything else an income row needs (`F1`, `I01`, NIF
type, period). Adding a column per AEAT field was rejected: it turns a ledger change into a large UI change for values
that have one sensible default.

**2. `invoice_type` is a `StrEnum` (`F1`, `F2`) in `app/core`, NOT NULL with `server_default 'F1'`.** Stored the way the
other enums are, so the OpenAPI schema lists the values and the frontend gets `invoiceTypeValues` from `gen:api` with no
hand-maintained list. A plain string with a pattern was rejected for losing that. Rectificativas (`R1`–`R5`) would need
a reference to the corrected invoice and are left out; the enum can grow later without a schema change because it is
stored as text. An explicit `null` on PATCH is a 422 (the column is NOT NULL), as for an income's `invoice_number`.

**3. `invoice_number` and the activity fields are trimmed text with blank stored as `null`.** A new
optional-short-text annotation beside `FreeText` adds a maximum length (50 for the invoice number, matching the income
column; 5 for the activity fields) checked after trimming, so an oversize value is a 422 on Postgres as well as SQLite
instead of a database error. Not unique: two providers can reuse a number, and a repeat is not an error here.

**4. `provider_country` copies the income rule exactly.** Same pattern, same `vat_matches_country`, a model validator on
create and a merged-value check in the PATCH endpoint (country or tax id sent, the other taken from the stored row). The
check is judged on `provider_*` names, with the message naming those fields. It is written out a third time rather than
refactored into a shared helper: a refactor is outside this change, and the three call sites differ in field names and
error text.

**5. Activity fields live on the entity, as two nullable `String(5)` columns.** They describe the owner's activity and
sit beside `iae_epigrafe`, which is already entity-level. They are plain text because the only evidence for the values
(`A`, `05` in the sample file) carries no code list; a dropdown would mean guessing the list. The settings page sends
them like the other optional fields (trimmed, emptied means `null`). Making them required was rejected: the entity
create flow and every existing entity would break; the export will instead name what is missing.

**6. Migration: one Alembic revision, no data changes.** Three nullable columns and one `server_default` column on
`expenses`, two nullable columns on `legal_entities`. Autogenerate is checked by hand (the `server_default` and the
non-native enum length), then an upgrade/downgrade/upgrade cycle and `alembic check` are run on the Postgres container,
as for earlier revisions. The SQLite tests build the schema from the models, so they cannot catch a migration mistake.

**7. Frontend: the expense dialog gets three controls, the settings page two.** The country select repeats the income
dialog's markup and logic (EU group, other group, empty option, VAT-prefix hint under the tax id), per the project's
no-dialog-abstraction rule. The invoice type is a select with F1 preselected; it is always sent (create and edit), since
the backend column is NOT NULL and F1 is its default anyway. Invoice number and country are sent on create only when
filled and as `null` on edit when emptied, like the other optional fields. `pick(contact)` also sets the country
(`contact.country ?? ''`), consistent with the identity fields being replaced and with the income dialog. The labels
for F1/F2 live in `core/labels.ts` and every string is a key in both language catalogues.

## Risks / Trade-offs

- [The meaning of the activity values is unverified] → They are free text with a short hint; the export change will
  research AEAT's list and validate there, where a wrong value can be explained next to the file it ruins.
- [Existing gastos have no country or number] → Left `null` on purpose. The export treats a missing country with the
  review-list approach already used for Modelo 349, not by guessing in a migration.
- [A third copy of the VAT-prefix check] → Accepted; the cost of drift is small and tests cover all three. Revisit if a
  fourth appears.
- [An old gasto whose tax id disagrees with a country chosen later] → The PATCH is rejected until the tax id is
  corrected, exactly like an income. This is the intended guard, not a bug.
- [`F2` is only a label here] → Nothing in the IVA or IRPF figures reads it; a simplified invoice's IVA-inclusive total
  is not modelled. The follow-up export carries it through unchanged.
- [`gen:api` needs the backend running] → The regenerated `schema.ts` is committed, as the project already requires.

## Migration Plan

1. Add the model columns and schemas, autogenerate and review the revision.
2. Run `alembic upgrade head` on the dev Postgres, then downgrade one step and upgrade again, and `alembic check`.
3. Deploy backend with the migration before the frontend build that sends the new fields; the new fields are optional
   and `invoice_type` has a default, so an older frontend keeps working against the new backend.
4. Rollback: `alembic downgrade -1` drops the five columns; no other table references them.
