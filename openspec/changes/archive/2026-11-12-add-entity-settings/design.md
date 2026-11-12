# Design

## Context

`LegalEntity` has name, NIF, CNAE, IAE and two regime strings. `PATCH /entities/{id}` exists but its schema omits `nif` and allows an explicit `null` for `name` (a 500 at the NOT NULL column). `DELETE /entities/{id}` deletes through the ORM cascade (`all, delete-orphan` to incomes, expenses, assets and contacts). On the frontend `EntityContext` loads the list with `httpResource`, derives `selected` (remembered id, else the first entity) and `state` (`empty` shows the first-entity screen through `EntityGate`); it has `create` and `reload` but no update or delete. See proposal.md for why.

## Goals / Non-Goals

**Goals:**
- Any field a user typed at creation can be corrected, and the invoice details can be entered.
- Deleting an entity is possible but takes two deliberate steps and says what is lost.

**Non-Goals:**
- No soft delete, archive or export before delete.
- No change to how entity isolation works (`get_owned_entity` stays the chokepoint).
- No NIF format or IBAN checksum validation.

## Decisions

**Invoice details are plain nullable columns on `LegalEntity`**, added to `LegalEntityBase` so create and read carry them too, while the create screen stays as it is. Alternative: a separate `entity_profile` table. Rejected: one row per entity, always read together, and no other consumer.

**`address` is one free-text, multi-line column** (`Text`), not street/postal code/city. The invoice prints the block as typed. `email` (255), `phone` (32) and `iban` (34, the IBAN maximum) are strings.

**NIF is editable through the same PATCH.** Incomes and expenses hold the *client's* or *provider's* tax id, not the entity's, so a changed NIF rewrites no ledger row; it changes the identity shown in the switcher and on re-downloaded invoices. That drift is accepted, as for the other issuer details.

**Required fields reject an explicit null in the update schema** (a validator on `LegalEntityUpdate` that fails with 422 when `name` or `nif` is sent as `null`), instead of dropping the field. A client that sends null learns it is wrong. Optional fields keep `null` meaning "clear".

**The delete warning uses a dedicated `GET /entities/{id}/summary`** returning `income_count`, `expense_count`, `asset_count` and `contact_count`, behind `get_owned_entity`. Alternative: counts on `LegalEntityRead`, as contacts do. Rejected: the entity list loads once per session, so a count on it would be stale exactly when it matters; one call when the dialog opens is always current.

**The typed confirmation compares the typed text, trimmed, with the entity's name exactly** (case-sensitive). The Delete button stays disabled until it matches. Alternative: the shared `ConfirmDialog`. Rejected: one click away from losing every ledger row.

**The settings page is a route under `EntityGate`** (`ajustes`, like `gastos` and `ingresos`), linked from the switcher menu, so it only renders once an entity is known. A saved edit replaces the entity in `EntityContext`'s list (the way `create` appends), so the switcher updates without a reload.

**After a delete the context removes the entity and the page navigates to `gastos`.** `selected` already falls back to the first remaining entity, and an empty list already makes `EntityGate` show the first-entity screen; the remembered-id effect clears a dropped id. The page must navigate away because it would otherwise keep showing another entity's settings.

## Risks / Trade-offs

- [The cascade may delete in an order Postgres rejects (an asset points at its gasto)] → the test engine is SQLite without FK enforcement and cannot show it; one manual delete of an entity with a linked asset and gasto against the Postgres container is a task.
- [A mistyped delete is permanent] → typed name plus counts; no further safeguard is added.
- [An invoice downloaded before a NIF or address change differs from one downloaded after] → accepted, see Decisions.

## Open Questions

- Whether email gets a basic format check. Proposed default: stored trimmed, no validation.
- Whether IBAN is normalised (spaces removed, upper case) or stored as typed. Proposed default: trimmed, otherwise as typed, since the invoice prints it as the user wrote it.
