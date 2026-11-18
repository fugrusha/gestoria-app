# Design

## Context

See proposal.md for the motivation and the scope. Today `LegalEntity.iban` is a free-text `String(34)` with no checksum. Its only reader is `invoice_pdf._payment(entity)`, and its only editor is one field on the settings page. Nothing else reads it: not the reports, the libro registro export or import, or the 349.

The project already has the pattern this change repeats. Contacts are per-entity rows under `/entities/{id}/...`, depend on `get_owned_entity`, and are copied into incomes by value with a nullable pointer. Invoice numbers use a pre-check, a unique constraint and a 409. `LedgerTable`, `CrudData` and a dialog make a list screen.

Constraints that shape the approach:
- Isolation is enforced at the application layer by `get_owned_entity`, and the SQLite tests do not enforce FKs.
- The generated API types (`src/app/api/schema.ts`) are committed and regenerated with `npm run gen:api`.
- `core/i18n-keys.spec.ts` fails on a key nothing uses, so removing the IBAN field means removing its keys.
- Alembic migrations run against Postgres; the SQLite tests build the schema from the models.

## Goals / Non-Goals

**Goals:**
- A list of bank accounts per entity, with the checksum and the uniqueness the dashboard's later grouping by IBAN needs (plain string equality).
- An invoice's payment IBAN that no later edit of the accounts can change.
- A migration that leaves every existing invoice printing exactly the payment section it printed before.

**Non-Goals:**
- A balance, a tax-reserve flag, a currency, BIC/SWIFT, a default account, an income-to-account pointer, recorded payments and any dashboard figure (see the proposal).
- Per-country IBAN length rules. The mod-97 checksum catches nearly every typo, and a table of lengths is data to maintain for a one-user app. Revisit if a wrong-length IBAN ever passes.
- Reading IBANs in the libro registro export or import.

## Decisions

### 1. A table of accounts, no pointer from the income

`bank_accounts(id, entity_id FK indexed, iban String(34), label String(100) null, created_at, updated_at)` with `UniqueConstraint("entity_id", "iban", name="uq_bank_accounts_entity_id_iban")`. `LegalEntity.bank_accounts` is a relationship with `cascade="all, delete-orphan"`, so entity deletion takes the accounts with it. The SQLite tests cannot show an FK ordering failure, so the migration and the entity deletion get one run on the Postgres container.

`Income.payment_iban` is a nullable `String(34)` holding a copy. Alternatives:
- *FK `account_id` on the income*: it gives the delete dialog a count of invoices that used the account, and the dashboard a join. It breaks "editing or deleting an account never changes a past invoice", and needs `SET NULL` logic like the contact's. Rejected; the dashboard groups by string equality instead, which is why the IBAN is normalised and unique.
- *Keep the entity's IBAN and add a "default" flag*: rejected, since the point is choosing per invoice.

The cost is that the delete confirmation cannot warn "N invoices used this account". It says that invoices keep their IBAN, which is the true and sufficient message.

### 2. The checksum is checked on the account, not on the income

New `app/core/iban.py`: `normalise_iban` (strip all whitespace, upper-case), `is_valid_iban` (shape `^[A-Z]{2}\d{2}[A-Z0-9]{1,30}$` and mod-97 equal to 1, by moving the first four characters to the end, mapping letters to 10-35 and taking the integer modulo 97). It uses plain `int`, since it is not money. `format_iban` (groups of four) goes with the other output formats in `app/core/formatting.py`.

- **Account create**: the schema validates normalise, shape and checksum, so a bad IBAN is a 422.
- **Account update**: the schema only normalises. The endpoint validates only when the IBAN changes from the stored one. The migration copies legacy entity IBANs as they are, so some accounts can fail the check, and the dialog resends the IBAN on a label-only edit. Without this exemption a legacy account could not be renamed.
- **Income `payment_iban`**: normalise (blank becomes null) and length 34. Never the checksum. The same legacy value was copied to the incomes, and the edit form resends it, so checking it would turn an unrelated edit into a 422. The account list is a convenience of the form, not a rule of the API, so the income also does not have to equal an account's IBAN.

Alternative considered: validate the income only when its value changed. It needs the stored row inside the schema validator or a second check in the endpoint, for a field whose value the user cannot type anyway (the form offers a dropdown).

A new `PaymentIban` annotated type lives in `app/schemas/types.py` next to `FreeText`; the entity schemas lose their `Iban` type.

### 3. Uniqueness mirrors the invoice number

The endpoint pre-checks the normalised IBAN among the entity's accounts and answers 409 on create and update (excluding the account itself); a unique-constraint `IntegrityError` at commit maps to the same 409 for concurrent requests. Same-entity only: two entities may hold the same IBAN, since a joint account can belong to two legal entities of one person.

### 4. Listing order

`ORDER BY label IS NULL, lower(label), iban`: labelled accounts first, alphabetical, then the unlabelled by IBAN. `created_at` has second resolution on SQLite and cannot give a stable order in the tests, and the dropdown on the invoice form wants a predictable one. `LedgerTable` sorts client-side anyway.

### 5. The PDF prints the income's IBAN

`_payment(pdf, income)` reads `income.payment_iban` and prints it with `format_iban`; with none there is no section. The issuer block keeps reading the entity's current data, so the PDF now mixes current issuer data with a frozen payment IBAN. That is the intended asymmetry: where to pay is part of what the invoice said when it was issued.

### 6. Migration (one revision after `a3f9c1d27b54`)

Upgrade, in this order, using SQLAlchemy Core constructs and Python for the normalisation, since the data is a handful of rows and the logic must be identical to `normalise_iban`:
1. Create `bank_accounts` and its unique constraint and index.
2. Add `incomes.payment_iban` (nullable).
3. For each entity whose `iban` is not blank: normalise it (spaces stripped, upper-cased, a failing checksum kept), insert one account with no label, and set `payment_iban` to the same value on **all** of that entity's incomes, issued or not.
4. Drop `legal_entities.iban`.

Downgrade: re-add `iban`, copy the earliest account of each entity back (by `created_at`, then IBAN), drop `payment_iban`, drop the table. Per-invoice choices and further accounts are lost on downgrade, which is acceptable for a downgrade. Verified by upgrade, downgrade, upgrade on the Postgres container with an entity that has an IBAN with spaces and incomes.

The migration inlines its own normalisation, not an import from `app`, so a later change to the helper cannot alter an old revision.

### 7. Frontend shape

- `bank-accounts/` mirrors `contacts/`: `BankAccountsData extends CrudData` (path `bank-accounts`), `BankAccountList` over `LedgerTable` (columns label and IBAN, the IBAN shown through a frontend `formatIban` in `core/`; the filter matches the IBAN without spaces), and `BankAccountDialog`. Status mapping for the dialog's errors: 409 to the duplicate message, 422 to the checksum message. The route is `cuentas` under the gated children, and the nav link is in the `nav.books` group (icon `account_balance`).
- Income form: the chosen IBAN is kept apart from the Signal Form model, like `contactId`, as a `linkedSignal<string | undefined>` seeded from the income or copy source's `payment_iban` (empty string is an explicit "none"). `undefined` means untouched. The effective value is the choice when defined; otherwise, while creating and not copying, the IBAN of the single account, if the list has exactly one; otherwise none. So the preselection is not a user change and `hasChanges()` ignores it, while picking one sets a flag as `contactPicked` does.
- The options are the loaded accounts plus, when the effective value matches none, the stored IBAN as its own option. If the accounts request fails the options are just that stored IBAN and none, and the form still saves.
- The form asks for the accounts through `BankAccountsData.list`, so a spec that opens it must answer `GET .../bank-accounts` as it already does for the contacts, or `whenStable()` waits forever.
- Settings: remove the IBAN field, its keys and `iban` from the payload; `LegalEntitySummary` gains `account_count`; `DeleteEntityDialog` shows a fifth count with plural keys.
- Regenerate `schema.ts` (the backend must be running).

### 8. What copying does

A copy takes the source's `payment_iban` exactly, including none, so the single-account preselection applies only to a new ingreso. A source that deliberately had no payment section does not grow one. If the source's account was deleted its IBAN is shown as its own option, the same rule as on the edit page.

## Risks / Trade-offs

- [Incomes created or imported after the migration have no payment IBAN, where they used to print the entity's] → Accepted; the user picks per invoice, and with one account it is preselected. Rows imported from ContaSimple's file get none, and the import is not changed.
- [Removing `iban` from the entity API breaks any client that sends or reads it] → The SPA is the only client and is changed here; Pydantic ignores an unknown field on write, so an old client does not get a 422.
- [A legacy IBAN with a failing checksum survives as an account] → Kept deliberately, editable by label, and replaceable by a valid IBAN. It is not silently corrected.
- [The unique constraint can fail the migration on Postgres] → It cannot: a legacy entity has one IBAN, so each entity gets at most one account.
- [The SQLite tests do not enforce FKs or the cascade order] → One manual run on the Postgres container for the migration cycle and an entity deletion with accounts, noted in the tasks. Done on 2026-11-18, on a scratch database of the container (not the dev one): `upgrade`, `downgrade -1`, `upgrade` and `alembic check` ("No new upgrade operations detected") passed with an entity whose IBAN was `es91 2100 0418 4502 0005 1332` and two incomes, one with no IBAN and one with a whitespace-only one. The first got one unlabelled account and `payment_iban` `ES9121000418450200051332` on both incomes, the other two got none, and the downgrade restored the first entity's IBAN. Through the API, deleting an entity with an income, a gasto with a linked asset, a contact and two accounts answered 204 and left no row of that entity in `bank_accounts`, `incomes`, `expenses`, `assets` or `contacts`.
- [Per-country length is not checked] → See Non-Goals.
