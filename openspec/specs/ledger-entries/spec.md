# ledger-entries Specification

## Purpose

Defines the Libro de Ingresos, Libro de Gastos and Libro de Bienes de Inversión entries a legal entity keeps, how each entry's IVA treatment is classified, and the guarantee that one user's entity data is never visible to another user.

## Requirements

### Requirement: Ledger entries are scoped to an owned legal entity
The system SHALL expose incomes, expenses and assets only under `/entities/{entity_id}/...` and SHALL serve them only when the entity belongs to the authenticated user.

#### Scenario: Owner manages entries
- **WHEN** an authenticated user creates, lists, reads, updates or deletes an income, expense or asset under an entity they own
- **THEN** the operation succeeds and affects only that entity's entries

#### Scenario: Another user's entity is indistinguishable from a missing one
- **WHEN** an authenticated user calls any income, expense, asset or report route under an entity owned by someone else
- **THEN** the system responds 404, the same as for an entity that does not exist

#### Scenario: Unauthenticated access is rejected
- **WHEN** a request without a valid bearer token targets any ledger route
- **THEN** the system responds 401

#### Scenario: Entry id from another entity
- **WHEN** a user requests an entry id that exists but belongs to a different entity, even one they also own, through the wrong entity's path
- **THEN** the system responds 404

### Requirement: Ledger entries support full lifecycle
The system SHALL support create, list, read, partial update and delete for incomes, expenses and assets, returning computed amounts on read.

#### Scenario: Create returns computed amounts
- **WHEN** an income with base 1000.00, IVA rate 21 and withholding rate 15 is created
- **THEN** the response includes `iva_amount` 210.00, `irpf_withholding_amount` 150.00 and `total_amount` 1060.00

#### Scenario: Partial update
- **WHEN** a single field of an existing entry is patched
- **THEN** only that field changes and computed amounts reflect the new value

#### Scenario: Delete
- **WHEN** an entry is deleted
- **THEN** it no longer appears in listings or report totals and a repeat read responds 404

### Requirement: Expenses use a fixed category picklist
The system SHALL accept for an expense category only the 32 ContaSimple gasto accounts, 600, 602, 607, 621, 622, 623, 6231, 624, 625, 626, 627, 628, 629, 6291, 6292, 6293, 6294, 6295, 6297, 631, 640, 641, 642, 6421, 6422, 649, 660, 662, 663, 680, 681 and 682, and SHALL reject any other value, including the previous category names.

#### Scenario: Unknown category
- **WHEN** an expense is created with a category outside the picklist
- **THEN** the system responds 422 and stores nothing

#### Scenario: Account accepted
- **WHEN** an expense is created with category 6294
- **THEN** it is stored and returned with category 6294

#### Scenario: Previous category name rejected
- **WHEN** an expense is created with category material_oficina
- **THEN** the system responds 422 and stores nothing

### Requirement: Incomes and expenses carry an IVA operation type
The system SHALL record for each income and expense an operation type of taxable, exempt, non-subject or reverse charge, defaulting to taxable, in addition to its IVA rate.

#### Scenario: Default is taxable
- **WHEN** an income or expense is created without an operation type
- **THEN** it is stored as taxable

#### Scenario: Non-taxable operation carries no IVA
- **WHEN** an entry has operation type exempt or non-subject
- **THEN** its IVA amount is 0.00 regardless of any supplied rate

#### Scenario: Zero-rate taxable is distinct from exempt
- **WHEN** one entry is taxable at 0% and another is exempt
- **THEN** the two remain distinguishable in stored data and in reports

#### Scenario: Reverse charge
- **WHEN** an entry has operation type reverse charge
- **THEN** it is excluded from the entry's own invoiced IVA and is reported separately for Modelo 303

### Requirement: Assets record a manual annual amortization
The system SHALL store each asset's acquisition date, acquisition cost, a manually entered annual amortization amount, without computing it from coefficient tables, and an amortization method chosen from a fixed list of monthly, quarterly or full year, defaulting to monthly.

#### Scenario: Manual amount is stored as given
- **WHEN** an asset is created with annual amortization 200.00
- **THEN** the system returns 200.00 and does not recompute it

#### Scenario: Default method is monthly
- **WHEN** an asset is created without an amortization method
- **THEN** it is stored and returned with the monthly method

#### Scenario: Method chosen explicitly
- **WHEN** an asset is created or patched with the quarterly or full-year method
- **THEN** the system stores and returns that method

#### Scenario: Unknown method
- **WHEN** an asset is created or patched with a method outside the fixed list
- **THEN** the system responds 422 and stores nothing

#### Scenario: Existing assets keep working
- **WHEN** assets stored before amortization methods existed are read
- **THEN** each is returned with the monthly method

### Requirement: Asset values are validated
The system SHALL reject an asset whose acquisition cost is not above zero, whose annual amortization is negative, or whose annual amortization exceeds its acquisition cost, judged on the values the asset would have after the request.

#### Scenario: Non-positive cost on create
- **WHEN** an asset is created with acquisition cost 0.00 or less
- **THEN** the system responds 422 and stores nothing

#### Scenario: Negative amortization
- **WHEN** an asset is created or patched with a negative annual amortization
- **THEN** the system responds 422 and stores nothing

#### Scenario: Amortization above cost
- **WHEN** an asset is created with annual amortization greater than its acquisition cost
- **THEN** the system responds 422 and stores nothing

#### Scenario: Patch judged against stored values
- **WHEN** an asset with cost 1000.00 is patched with only an annual amortization of 1500.00
- **THEN** the system responds 422 and the stored asset is unchanged

#### Scenario: Zero amortization allowed
- **WHEN** an asset is created with annual amortization 0.00
- **THEN** the system accepts it

### Requirement: Incomes record an optional client country
The system SHALL let an income carry a client country as an ISO 3166-1 alpha-2 code in upper case, SHALL return it on read, and SHALL accept an income without one.

#### Scenario: Country stored
- **WHEN** an income is created with client country DE
- **THEN** the system returns client country DE

#### Scenario: Country is optional
- **WHEN** an income is created without a client country
- **THEN** it is stored with no client country and is returned with a null one

#### Scenario: Existing incomes keep working
- **WHEN** incomes stored before client countries existed are read
- **THEN** each is returned with a null client country and all its amounts unchanged

#### Scenario: Country cleared
- **WHEN** an income is patched with a null client country
- **THEN** the stored country is cleared

#### Scenario: Malformed country
- **WHEN** an income is created or patched with a client country that is not two upper-case letters, such as "de", "DEU" or "1A"
- **THEN** the system responds 422 and stores nothing

### Requirement: The client VAT number matches the country of an EU client
The system SHALL reject an income whose client country is an EU member state other than Spain and whose client tax id begins with letters that are not that country's VAT prefix, judged on the values the income would have after the request, and SHALL accept a missing tax id. Greece uses the prefix EL.

#### Scenario: Matching prefix
- **WHEN** an income is created with client country FR and tax id FR12345678901
- **THEN** the system accepts it

#### Scenario: Greek prefix
- **WHEN** an income is created with client country GR and tax id EL123456789
- **THEN** the system accepts it, and a tax id beginning GR is rejected with 422

#### Scenario: Mismatching prefix
- **WHEN** an income is created with client country DE and tax id FR12345678901
- **THEN** the system responds 422 and stores nothing

#### Scenario: Tax id without a prefix is not guessed
- **WHEN** an income is created with client country DE and tax id 123456789
- **THEN** the system accepts it as given and does not add a prefix

#### Scenario: Missing tax id allowed
- **WHEN** an income is created with client country DE and no tax id
- **THEN** the system accepts it

#### Scenario: Other countries are not checked
- **WHEN** an income is created with client country US or ES and any tax id
- **THEN** the system accepts it

#### Scenario: Patch judged against stored values
- **WHEN** an income stored with client country DE and tax id DE123456789 is patched with only a client country of FR
- **THEN** the system responds 422 and the stored income is unchanged

### Requirement: Incomes and expenses can link to a contact
The system SHALL let an income or expense carry an optional link to a contact of the same entity, SHALL return it on read, and SHALL accept an entry without one.

#### Scenario: Link stored
- **WHEN** an income is created with the id of a contact of the same entity
- **THEN** the system returns that contact id on the income

#### Scenario: Link is optional
- **WHEN** an income or expense is created without a contact
- **THEN** it is stored and returned with a null contact id

#### Scenario: Link cleared
- **WHEN** an income or expense is patched with a null contact id
- **THEN** the stored link is cleared and its other values are unchanged

#### Scenario: Link changed by patch
- **WHEN** an expense is patched with the id of another contact of the same entity
- **THEN** the system returns the new contact id

#### Scenario: Existing entries keep working
- **WHEN** incomes and expenses stored before contacts existed are read
- **THEN** each is returned with a null contact id and all its values and amounts unchanged

### Requirement: A contact link must point to a contact of the same entity
The system SHALL reject an income or expense whose contact id does not belong to an existing contact of the entity in the request path.

#### Scenario: Contact of another entity
- **WHEN** an income is created or patched with the id of a contact that belongs to a different entity, even one the user also owns
- **THEN** the system responds 422 and stores nothing

#### Scenario: Unknown contact
- **WHEN** an expense is created or patched with a contact id that does not exist
- **THEN** the system responds 422 and stores nothing

### Requirement: A linked entry keeps its own counterparty values
The system SHALL store the client or provider name, tax id and other values of an income or expense on the entry itself, independently of the contact it links to, so that changing or deleting the contact never changes the entry.

#### Scenario: Contact renamed
- **WHEN** a contact linked to an income is renamed
- **THEN** the income still returns the client name it was recorded with

#### Scenario: Contact tax id changed
- **WHEN** a contact linked to incomes is patched with a different tax id
- **THEN** those incomes return their original client tax id and Modelo 349 groups them as before

#### Scenario: Contact deleted
- **WHEN** a contact linked to an income is deleted
- **THEN** the income remains with every value unchanged and a null contact id

#### Scenario: Link does not drive validation
- **WHEN** an income is created with a contact link and its own client country and tax id
- **THEN** the income is judged on its own values, not on the contact's

### Requirement: Incomes record an optional client address and notes
The system SHALL let an income carry a client address and notes, each free text that may span several lines, SHALL return them on read, and SHALL accept an income without either.

#### Scenario: Stored as given
- **WHEN** an income is created with a three-line client address and notes of two lines
- **THEN** both are stored and returned with their line breaks, after trimming surrounding whitespace

#### Scenario: Created without them
- **WHEN** an income is created without a client address or notes
- **THEN** both are returned as empty

#### Scenario: Cleared on update
- **WHEN** an income is patched with a null client address or null notes
- **THEN** that value is empty afterwards and the other fields are unchanged

#### Scenario: Reports are unaffected
- **WHEN** an income's client address or notes are set or changed
- **THEN** no report total, Modelo 349 operator or computed amount changes

### Requirement: An income can be marked as issued
The system SHALL let an income carry an issued timestamp that is empty until the owner marks the income as issued, SHALL set it only through a dedicated action that records the current time and keeps the first value when repeated, SHALL NOT accept it on create or update, SHALL offer no way to clear it, and SHALL leave every computed amount and report unchanged.

#### Scenario: Not issued by default
- **WHEN** an income is created, or an income existed before this change
- **THEN** its issued timestamp is returned as empty

#### Scenario: Marked as issued
- **WHEN** the owner marks an income that is not issued as issued
- **THEN** the response is 200 and the income's issued timestamp is the current time

#### Scenario: Marked again
- **WHEN** the owner marks an already issued income as issued again
- **THEN** the response is 200 and the issued timestamp is the one set the first time

#### Scenario: Not writable through create or update
- **WHEN** an income is created or patched with an issued timestamp in the body
- **THEN** that value is not stored and an existing stamp is unchanged

#### Scenario: An issued income can still be edited
- **WHEN** the owner patches the base amount of an issued income
- **THEN** the base changes and the issued timestamp is unchanged

#### Scenario: Another entity or user
- **WHEN** a user marks an income through an entity path it does not belong to, or under an entity owned by someone else
- **THEN** the system responds 404 and the income is unchanged

#### Scenario: No token
- **WHEN** the issue action is requested without a valid bearer token
- **THEN** the system responds 401

#### Scenario: Reports are unaffected
- **WHEN** an income is marked as issued
- **THEN** no report total, Modelo 349 operator or computed amount changes

### Requirement: Expenses record an optional provider invoice number
The system SHALL let an expense carry the provider's invoice number as text, trimmed of surrounding whitespace and at most 50 characters, SHALL return it on read, and SHALL accept an expense without one. The number is not unique and no report reads it.

#### Scenario: Number stored
- **WHEN** an expense is created with invoice number " INV-1407 "
- **THEN** the system returns invoice number "INV-1407"

#### Scenario: Number is optional
- **WHEN** an expense is created without an invoice number
- **THEN** it is stored and returned with a null invoice number

#### Scenario: Same number twice
- **WHEN** two expenses of the same entity are created with the same invoice number
- **THEN** the system accepts both

#### Scenario: Number cleared
- **WHEN** an expense is patched with a null invoice number
- **THEN** the stored number is cleared and the other fields are unchanged

#### Scenario: Blank number
- **WHEN** an expense is created or patched with an invoice number of only spaces
- **THEN** it is stored as empty and returned as null

#### Scenario: Number too long
- **WHEN** an expense is created or patched with an invoice number of more than 50 characters
- **THEN** the system responds 422 and stores nothing

#### Scenario: Existing expenses keep working
- **WHEN** expenses stored before invoice numbers existed are read
- **THEN** each is returned with a null invoice number and all its amounts unchanged

#### Scenario: Reports are unaffected
- **WHEN** an expense's invoice number is set or changed
- **THEN** no report total or computed amount changes

### Requirement: Expenses record an optional provider country
The system SHALL let an expense carry a provider country as an ISO 3166-1 alpha-2 code in upper case, SHALL return it on read, and SHALL accept an expense without one.

#### Scenario: Country stored
- **WHEN** an expense is created with provider country US
- **THEN** the system returns provider country US

#### Scenario: Country is optional
- **WHEN** an expense is created without a provider country
- **THEN** it is stored with no provider country and is returned with a null one

#### Scenario: Country cleared
- **WHEN** an expense is patched with a null provider country
- **THEN** the stored country is cleared

#### Scenario: Malformed country
- **WHEN** an expense is created or patched with a provider country that is not two upper-case letters, such as "us", "USA" or "1A"
- **THEN** the system responds 422 and stores nothing

#### Scenario: Existing expenses keep working
- **WHEN** expenses stored before provider countries existed are read
- **THEN** each is returned with a null provider country and all its amounts unchanged

#### Scenario: Reports are unaffected
- **WHEN** an expense's provider country is set or changed
- **THEN** no report total, Modelo 349 operator or computed amount changes

### Requirement: The provider VAT number matches the country of an EU provider
The system SHALL reject an expense whose provider country is an EU member state other than Spain and whose provider tax id begins with letters that are not that country's VAT prefix, judged on the values the expense would have after the request, and SHALL accept a missing tax id. Greece uses the prefix EL.

#### Scenario: Matching prefix
- **WHEN** an expense is created with provider country IE and provider tax id IE9740425P
- **THEN** the system accepts it

#### Scenario: Greek prefix
- **WHEN** an expense is created with provider country GR and provider tax id EL123456789
- **THEN** the system accepts it, and a provider tax id beginning GR is rejected with 422

#### Scenario: Mismatching prefix
- **WHEN** an expense is created with provider country DE and provider tax id FR12345678901
- **THEN** the system responds 422 and stores nothing

#### Scenario: Tax id without a prefix is not guessed
- **WHEN** an expense is created with provider country DE and provider tax id 123456789
- **THEN** the system accepts it as given and does not add a prefix

#### Scenario: Missing tax id allowed
- **WHEN** an expense is created with provider country DE and no provider tax id
- **THEN** the system accepts it

#### Scenario: Other countries are not checked
- **WHEN** an expense is created with provider country US or ES and any provider tax id
- **THEN** the system accepts it

#### Scenario: Patch judged against stored values
- **WHEN** an expense stored with provider country DE and provider tax id DE123456789 is patched with only a provider country of FR
- **THEN** the system responds 422 and the stored expense is unchanged

#### Scenario: Patch of the tax id judged against the stored country
- **WHEN** an expense stored with provider country DE is patched with only a provider tax id of FR12345678901
- **THEN** the system responds 422 and the stored expense is unchanged

### Requirement: Expenses carry an invoice type
The system SHALL record for each expense an invoice type of F1 (full invoice) or F2 (simplified invoice), defaulting to F1, SHALL return it on read, and SHALL reject any other value.

#### Scenario: Default is F1
- **WHEN** an expense is created without an invoice type
- **THEN** it is stored and returned as F1

#### Scenario: Simplified invoice
- **WHEN** an expense is created or patched with invoice type F2
- **THEN** the system stores and returns F2

#### Scenario: Unknown type
- **WHEN** an expense is created or patched with an invoice type outside F1 and F2, such as "R1" or "f1"
- **THEN** the system responds 422 and stores nothing

#### Scenario: Type cannot be cleared
- **WHEN** an expense is patched with a null invoice type
- **THEN** the system responds 422 and the stored type is unchanged

#### Scenario: Existing expenses keep working
- **WHEN** expenses stored before invoice types existed are read
- **THEN** each is returned as F1 and all its amounts unchanged

#### Scenario: Reports are unaffected
- **WHEN** an expense's invoice type is changed
- **THEN** no report total or computed amount changes

### Requirement: Incomes carry an income account
The system SHALL record for each income one of the 9 ContaSimple ingreso accounts, 700, 705, 7098, 7099, 740, 746, 747, 752 and 769, defaulting to 705 when none is given, and SHALL reject any other value.

#### Scenario: Default account
- **WHEN** an income is created without a category
- **THEN** it is stored and returned with category 705

#### Scenario: Account stored as given
- **WHEN** an income is created with category 740
- **THEN** it is returned with category 740

#### Scenario: Unknown account
- **WHEN** an income is created or patched with a category outside the ingreso accounts
- **THEN** the system responds 422 and stores nothing

#### Scenario: A gasto account is not an income account
- **WHEN** an income is created with category 623
- **THEN** the system responds 422 and stores nothing

#### Scenario: Patch keeps or changes the account
- **WHEN** an income with category 705 is patched with category 7098, and later patched without a category
- **THEN** it has category 7098 after the first patch and still 7098 after the second

#### Scenario: No effect on figures
- **WHEN** two incomes differ only in category
- **THEN** every IVA, IRPF and Modelo figure computed from them is the same

### Requirement: Incomes record an optional payment IBAN
The system SHALL let an income carry a payment IBAN, the account its invoice asks to be paid into, optional and empty by default, SHALL return it on read, and SHALL accept an income without one.

#### Scenario: Created without a payment IBAN
- **WHEN** an income is created without a payment IBAN
- **THEN** it is returned with a null payment IBAN

#### Scenario: Stored normalised
- **WHEN** an income is created with the payment IBAN "es91 2100 0418 4502 0005 1332"
- **THEN** it is stored and returned as "ES9121000418450200051332"

#### Scenario: Cleared on update
- **WHEN** an income is patched with a null payment IBAN, or one of only spaces
- **THEN** the payment IBAN is empty afterwards and the other fields are unchanged

#### Scenario: Too long
- **WHEN** an income is created or updated with a payment IBAN of more than 34 characters once spaces are removed
- **THEN** the system responds 422 and stores nothing

#### Scenario: Reports are unaffected
- **WHEN** an income's payment IBAN is set or changed
- **THEN** no report total, Modelo 349 operator, libro registro row or computed amount changes

### Requirement: The payment IBAN is a copy and is not checked against the entity's accounts
The system SHALL keep an income's payment IBAN as its own value, with no pointer to a bank account, SHALL NOT require it to equal an IBAN of the entity's accounts, SHALL NOT apply the IBAN checksum to it, and SHALL NOT change it when an account is edited or deleted.

#### Scenario: Account renamed or edited
- **WHEN** a bank account's IBAN or label is changed after an income copied its IBAN
- **THEN** the income's payment IBAN is unchanged

#### Scenario: Account deleted
- **WHEN** the bank account an income's payment IBAN was copied from is deleted
- **THEN** the income keeps its payment IBAN

#### Scenario: Value that matches no account
- **WHEN** an income is created or updated with a payment IBAN that no account of the entity has
- **THEN** it is stored as given, after normalising

#### Scenario: A legacy value does not block an edit
- **WHEN** an income whose stored payment IBAN fails the checksum is updated, with the same payment IBAN sent back, to change another field
- **THEN** the update succeeds
