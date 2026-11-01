# Design

## Context

Today `Asset` and `Expense` are unrelated tables. Modelo 130 sums every expense's `deductible_base_amount` plus the assets' year-to-date amortization (`_modelo_130_year_to_date` in `services/reports.py`), and Modelo 303 reads expenses only (`compute_modelo_303`). `Asset.acquisition_cost` is a stored column that the amortization service, the cost/amortization validation in `assets.py` and the list sorting all read. `Asset.acquisition_date` is both the date shown and the start of depreciation. Contacts already set the pattern for a nullable pointer validated against the entity (`ensure_contact_in_entity`), and the SQLite test engine does not enforce foreign keys, so rules that matter are checked in the endpoints.

The fiscal basis is `ai-docs/asset-iva-research.md` (see proposal.md for motivation).

## Goals / Non-Goals

**Goals:**
- One invoice, read once for IVA (the gasto) and once for IRPF (the asset's amortization), with no way to deduct the price twice in Modelo 130.
- Nothing that two values must agree on can silently disagree: cost and the 130 exclusion are derived from the link, not entered twice.
- Existing assets and gastos behave as before, with no data migration beyond one nullable column.

**Non-Goals:**
- A split of the IVA soportado by ordinary purchases (28/29) and bienes de inversión (30/31), or the regularization of investment goods. The soportado figure the app reports is one base and cuota pair, so the amount to pay is unaffected; only the box a purchase above EUR 3,005.06 belongs in differs.
- Mixed-use or partly deductible IVA on a linked purchase. That case stays a standalone asset with the cost typed including IVA.
- A screen to link an existing asset to an existing gasto. The API supports it; the user can also delete and re-enter with the toggle.
- Validating the annual amount against the simplified table, and changing the amortization methods.
- Renaming `acquisition_date`.

## Decisions

### The link lives on the asset, and the 130 exclusion is derived from it
`Asset.expense_id` is a nullable foreign key to `expenses.id` with a unique constraint, which is what makes it one asset per gasto. Modelo 130 excludes a gasto when an asset points at it: `_modelo_130_year_to_date` reads the set of linked expense ids for the entity once and skips those expenses, rather than loading a relationship per row.

Alternatives: a `capitalised` boolean on `Expense` (rejected: a second piece of state that can disagree with whether an asset exists, and it needs its own repair path), and `asset_id` on `Expense` (rejected: the gasto exists first and the asset is optional, and a legacy asset has no gasto to carry the pointer).

### The cost column stays and is synced on write
`Asset.acquisition_cost` remains a stored column, because the amortization service, the validation and the sorting already read it. One helper sets it from the gasto's base when an asset is linked or created from a gasto, and the gasto's update handler calls it when the base changes, in the same transaction. A base change that would leave the annual amortization above the new cost is rejected with 422 before anything is written. A linked asset rejects a different `acquisition_cost` in a request.

Alternative: derive the cost on read through a property (rejected: reports, validation and the list would each need the property, and the stored column would be dead for linked assets). The cost of this choice is that a direct database edit could separate the two; a test asserts they agree after every path that changes either side.

With eligibility limited to 100 % deductible taxable gastos, the non-deductible IVA that would belong in the cost is always 0, so the cost is the base. Widening eligibility later would change this one helper.

### Eligibility is one function applied from both sides
A gasto can have an asset only if it is `taxable`, at 100 % deductible and not in `amortizaciones`. One function judges this on the values the gasto would have after the request. The asset endpoints call it when linking, and the gasto's update handler calls it when the gasto already has an asset, so a patch cannot take a linked gasto out of eligibility. This follows the existing rule of judging patches on merged values.

### The gasto and its asset are created in one request
`ExpenseCreate` gains an optional `asset` object (annual amortization, method defaulting to monthly, optional acquisition date, optional description). The endpoint builds the gasto and the asset, validates both, and commits once, so a rejection stores neither. The description defaults to the gasto's description, then its provider name; the acquisition date defaults to the gasto's date. `ExpenseRead` gains `asset_id`.

Alternative: two requests from the browser, gasto first (rejected: a failure between them leaves a gasto that Modelo 130 deducts in full, which is the double-counting this change removes).

### `acquisition_date` is reused as the start of depreciation
The research confirms depreciation starts when the asset is ready for use, not at the invoice date. The existing column already does that job, so it stays on the asset, is prefilled from the invoice date only at creation, and is never changed by an edit of the gasto's date. A separate `in_service_date` would add a column and a migration for the same meaning. The cost is a misleading name, noted in `CLAUDE.md`.

### Linking and unlinking go through the asset
`expense_id` is accepted on asset create and patch. It is the one field of `AssetUpdate` that may be null, which unlinks and freezes the last cost. Linking a standalone asset overwrites its cost with the gasto's base. A second asset for the same gasto is 409; a link to a gasto of another entity, or to one that does not exist, is 422, like `contact_id`.

### Deleting
Deleting a gasto that has an asset is refused with 409 in the endpoint, and the foreign key is `ON DELETE RESTRICT` for Postgres. Deleting the asset leaves the gasto, which then counts in Modelo 130 as a current gasto again; the asset delete confirmation says so. The alternative of cascading the delete either way was rejected: removing a gasto must not silently change what was filed for IVA, and removing an asset should not delete an invoice.

### Frontend
- The create dialog adds a toggle with the amortization amount, method (the generated enum values) and start date, and sends the nested `asset` object. Eligibility is computed from the form model, and the toggle clears itself when the gasto stops qualifying. The edit dialog never offers it.
- The asset dialog disables the cost field when the asset has an `expense_id` and omits the cost from the patch.
- `LedgerTable` gets an optional map of HTTP status to translation key for delete failures, passed on to `httpErrorMessage`'s existing `byStatus`. The gasto list uses it for 409, so the message is translated and says to delete the asset first.
- New strings go in `i18n-es.ts` and `i18n-en.ts`; both languages get a spec for the new copy. `npm run gen:api` is rerun and `schema.ts` committed.

## Risks / Trade-offs

- [Editing a linked asset's start date or amortization rewrites past quarters of Modelo 130] → already true for assets; the existing delete warning is kept and extended, and `CLAUDE.md` keeps the note.
- [Deleting an asset flips its gasto back into Modelo 130 as a full gasto] → the confirmation warns; the gasto stays visible so the user can re-add an asset.
- [A purchase above EUR 3,005.06 is a bien de inversión for IVA and belongs in casillas 30/31] → the amount to pay is the same and the 303 view reports one soportado pair already; recorded as a non-goal and a candidate follow-up with a dialog hint.
- [A mixed-use laptop is tempting to enter with a 50 % deductible gasto] → the toggle is unavailable below 100 % and the note explains the standalone-asset route; the research marks tolerance of trivial private use as UNVERIFIED, so the copy does not promise it.
- [Cost and base could drift through a direct database edit] → tested after every write path; the helper is the only code that writes a linked cost.
- [The unique constraint and the 409 are not exercised by SQLite foreign keys] → the endpoint checks both, and the Alembic migration is verified against Postgres once with an upgrade/downgrade/upgrade cycle.

## Migration Plan

One Alembic revision adds `assets.expense_id` (nullable, foreign key to `expenses.id` with `ON DELETE RESTRICT`, unique, indexed). No data change: every existing asset has a null link and behaves as before. Downgrade drops the column; any links are lost and the linked gastos would count in Modelo 130 in full again. Verify with `alembic upgrade head`, `downgrade -1`, `upgrade head` and `alembic check` against the Postgres container.
