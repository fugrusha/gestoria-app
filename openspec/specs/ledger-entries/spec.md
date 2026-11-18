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

### Requirement: Incomes carry a currency, euro by default
The system SHALL record a currency on each income, EUR when none is given, and SHALL accept EUR or USD, rejecting any other value with 422. An income in EUR SHALL have no original amount, exchange rate, rate date or rate source, and SHALL be handled exactly as an income was before currencies existed.

#### Scenario: Default is euro
- **WHEN** an income is created with a base amount and no currency
- **THEN** it is stored and returned with currency EUR and null original amount, rate, rate date and rate source

#### Scenario: Existing incomes keep working
- **WHEN** incomes stored before currencies existed are read
- **THEN** each is returned with currency EUR, null original amount, rate, rate date and source, and all its amounts unchanged

#### Scenario: Unsupported currency
- **WHEN** an income is created or patched with currency GBP, "usd" or "EURO"
- **THEN** the system responds 422 and stores nothing

#### Scenario: Euro income with foreign fields
- **WHEN** an income in EUR is created with an original amount, a rate, a rate date or a rate source
- **THEN** the system responds 422 and stores nothing

### Requirement: A foreign-currency income stores its original amount and rate
The system SHALL require, for an income in a foreign currency, an original amount above zero with at most two decimals, an exchange rate above zero given as units of the currency per 1 EUR with at most eight decimals and stored exactly as given, a rate date, and a rate source of `ecb` or `manual`, and SHALL return them on read.

#### Scenario: Foreign income created
- **WHEN** an income is created with currency USD, original amount 1000.00, rate 1.0840, rate date 2026-11-14 and source ecb
- **THEN** it is stored and returned with those values, the rate as the string "1.0840"

#### Scenario: Missing piece
- **WHEN** an income in USD is created without an original amount, a rate, a rate date or a source
- **THEN** the system responds 422 and stores nothing

#### Scenario: Rate not above zero
- **WHEN** an income in USD is created with rate 0 or a negative rate
- **THEN** the system responds 422 and stores nothing

#### Scenario: Too many decimals
- **WHEN** an income in USD is created with an original amount of three decimals or a rate of nine decimals
- **THEN** the system responds 422 and stores nothing

#### Scenario: Manual rate
- **WHEN** an income in USD is created with source manual and a rate typed by the user
- **THEN** it is stored with source manual, and nothing checks the rate against the ECB's

#### Scenario: Rate date is not tied to the issue date
- **WHEN** an income issued on 2026-11-16 is created with rate date 2026-11-13
- **THEN** it is stored with both dates as given

### Requirement: The euro base of a foreign-currency income is derived
The system SHALL set the base amount of an income in a foreign currency to its original amount divided by its exchange rate, rounded once to the cent, half up, and SHALL reject a base amount sent with a foreign currency. IVA, IRPF withholding and total SHALL be computed in euros from that base as for any income.

#### Scenario: Base derived on create
- **WHEN** an income is created with currency USD, original amount 1000.00 and rate 1.0840
- **THEN** its base amount is 922.51 and its IVA amount at 21 % is 193.73

#### Scenario: Base sent with a foreign currency
- **WHEN** an income in USD is created with a base amount as well
- **THEN** the system responds 422 and stores nothing

#### Scenario: Euro income still needs a base amount
- **WHEN** an income in EUR is created without a base amount
- **THEN** the system responds 422 and stores nothing

#### Scenario: Withholding and total in euros
- **WHEN** an income in USD with base 922.51 after conversion has IRPF withholding rate 15
- **THEN** its withholding amount is 138.38 and its total is the euro base plus IVA minus the withholding

#### Scenario: Non-taxable foreign income
- **WHEN** an income in USD has operation type non-subject
- **THEN** its IVA amount is 0.00 and its base amount is still the converted euro figure

### Requirement: A patch of a foreign-currency income is judged on the merged values
The system SHALL, on a patch, check the currency rules against the values the income would have afterwards and SHALL recompute the base amount whenever the patch changes the currency, original amount or rate of a foreign-currency income, using the stored value of whichever of them the patch leaves out. Nothing else in a patch SHALL change the base amount.

#### Scenario: New original amount
- **WHEN** an income stored with USD, rate 1.0840 and base 922.51 is patched with original amount 2000.00 only
- **THEN** its base amount becomes 1845.02 and its rate and rate date are unchanged

#### Scenario: New rate
- **WHEN** the same income is patched with rate 1.1000 only
- **THEN** its base amount becomes 909.09 and its original amount is unchanged

#### Scenario: Unrelated change
- **WHEN** a foreign-currency income is patched with a new description only
- **THEN** its base amount, original amount and rate are unchanged

#### Scenario: Base amount patched on a foreign income
- **WHEN** an income in USD is patched with a base amount
- **THEN** the system responds 422 and the stored income is unchanged

#### Scenario: Euro income to foreign
- **WHEN** an income in EUR is patched with currency USD and no original amount, rate, rate date or source
- **THEN** the system responds 422 and the stored income is unchanged

#### Scenario: Euro income to foreign with everything
- **WHEN** an income in EUR is patched with currency USD, an original amount, a rate, a rate date and a source
- **THEN** its base amount is derived from them

#### Scenario: Foreign income back to euro
- **WHEN** an income in USD is patched with currency EUR
- **THEN** its original amount, rate, rate date and rate source are cleared and its base amount keeps the converted value, unless the patch also sends a base amount

### Requirement: Foreign-currency incomes feed every report in euros
The system SHALL count a foreign-currency income in Modelo 130, 303, 349 and 390, the libro registro export and the entity summary by its euro base amount, with no figure that depends on the currency, original amount or rate.

#### Scenario: Modelo 130 and 303
- **WHEN** an income in USD has a converted base of 922.51 and another income in EUR has a base of 77.49 in the same quarter
- **THEN** the quarter's ingresos computables are 1000.00 and the 303's devengado base is built from the same two euro figures

#### Scenario: Modelo 349
- **WHEN** a non-subject income in USD to a client in an EU country is placed on the 349
- **THEN** its base in the 349 is the euro base amount

#### Scenario: Libro registro
- **WHEN** the libro registro file is built for a quarter that has an income in USD
- **THEN** its row carries the euro base amount, and the file has no currency or rate column

#### Scenario: Later lookups change nothing
- **WHEN** an income in USD is stored and a different rate is later looked up for the same date
- **THEN** the stored income, and every report built from it, is unchanged
