# contacts Specification

## Purpose

Defines the contacts a legal entity keeps, the clients it invoices and the proveedores it buys from, with the identity and default values that speed up entering ingresos and gastos, and how a contact relates to the entries linked to it.

## Requirements

### Requirement: Contacts are scoped to an owned legal entity
The system SHALL expose contacts only under `/entities/{entity_id}/contacts` and SHALL serve them only when the entity belongs to the authenticated user.

#### Scenario: Owner manages contacts
- **WHEN** an authenticated user creates, lists, reads, updates or deletes a contact under an entity they own
- **THEN** the operation succeeds and affects only that entity's contacts

#### Scenario: Another user's entity is indistinguishable from a missing one
- **WHEN** an authenticated user calls any contact route under an entity owned by someone else
- **THEN** the system responds 404, the same as for an entity that does not exist

#### Scenario: Unauthenticated access is rejected
- **WHEN** a request without a valid bearer token targets any contact route
- **THEN** the system responds 401

#### Scenario: Contact id from another entity
- **WHEN** a user requests a contact id that exists but belongs to a different entity, even one they also own, through the wrong entity's path
- **THEN** the system responds 404

### Requirement: Contacts support full lifecycle
The system SHALL support create, list, read, partial update and delete for contacts, with a name required and every other field optional.

#### Scenario: Create with name only
- **WHEN** a contact is created with just a name
- **THEN** it is stored and returned with null tax id, country and defaults

#### Scenario: Missing name
- **WHEN** a contact is created without a name or with an empty one
- **THEN** the system responds 422 and stores nothing

#### Scenario: Partial update
- **WHEN** a single field of an existing contact is patched
- **THEN** only that field changes

#### Scenario: Optional field cleared
- **WHEN** a contact is patched with a null tax id, country or default
- **THEN** the stored value is cleared

#### Scenario: Delete of an unlinked contact
- **WHEN** a contact no income or expense is linked to is deleted
- **THEN** it no longer appears in listings and a repeat read responds 404

### Requirement: A contact can carry default values for entries
The system SHALL let a contact optionally store a default IVA rate, operation type, IRPF withholding rate, description, expense category, income category and deductible percentage, and SHALL treat a null default as no preference.

#### Scenario: Defaults stored as given
- **WHEN** a contact is created with default IVA rate 0, operation type non-subject and IRPF withholding rate 0
- **THEN** the system returns those values unchanged

#### Scenario: No default means no preference
- **WHEN** a contact is created without a default IVA rate
- **THEN** it is returned with a null default IVA rate and no rate is assumed

#### Scenario: Category uses the fixed picklist
- **WHEN** a contact is created or patched with a default category outside the gasto accounts
- **THEN** the system responds 422 and stores nothing

#### Scenario: Income category uses the fixed picklist
- **WHEN** a contact is created or patched with a default income category outside the ingreso accounts
- **THEN** the system responds 422 and stores nothing

#### Scenario: Both account defaults stored
- **WHEN** a contact is created with default category 623 and default income category 705
- **THEN** the system returns both values unchanged

#### Scenario: No income category by default
- **WHEN** a contact is created without a default income category
- **THEN** it is returned with a null default income category and no account is assumed

#### Scenario: Operation type uses the fixed choices
- **WHEN** a contact is created or patched with a default operation type outside the IVA operation types
- **THEN** the system responds 422 and stores nothing

#### Scenario: Percentage out of range
- **WHEN** a contact is created or patched with a default IVA rate, IRPF rate or deductible percentage below 0 or above 100
- **THEN** the system responds 422 and stores nothing

### Requirement: A contact country is a valid ISO code
The system SHALL let a contact carry an optional country as an ISO 3166-1 alpha-2 code in upper case and SHALL reject any other format.

#### Scenario: Country stored
- **WHEN** a contact is created with country DE
- **THEN** the system returns country DE

#### Scenario: Malformed country
- **WHEN** a contact is created or patched with a country that is not two upper-case letters, such as "de", "DEU" or "1A"
- **THEN** the system responds 422 and stores nothing

### Requirement: The VAT number of an EU contact matches its country
The system SHALL reject a contact whose country is an EU member state other than Spain and whose tax id begins with letters that are not that country's VAT prefix, judged on the values the contact would have after the request, and SHALL accept a missing tax id. Greece uses the prefix EL.

#### Scenario: Matching prefix
- **WHEN** a contact is created with country FR and tax id FR12345678901
- **THEN** the system accepts it

#### Scenario: Greek prefix
- **WHEN** a contact is created with country GR and tax id EL123456789
- **THEN** the system accepts it, and a tax id beginning GR is rejected with 422

#### Scenario: Mismatching prefix
- **WHEN** a contact is created with country DE and tax id FR12345678901
- **THEN** the system responds 422 and stores nothing

#### Scenario: Tax id without a prefix is not guessed
- **WHEN** a contact is created with country DE and tax id 123456789
- **THEN** the system accepts it as given and does not add a prefix

#### Scenario: Other countries are not checked
- **WHEN** a contact is created with country US or ES and any tax id
- **THEN** the system accepts it

#### Scenario: Patch judged against stored values
- **WHEN** a contact stored with country DE and tax id DE123456789 is patched with only a country of FR
- **THEN** the system responds 422 and the stored contact is unchanged

### Requirement: Contacts report how many entries are linked to them
The system SHALL return on every contact read the number of incomes and the number of expenses of the same entity linked to it.

#### Scenario: Counts of linked entries
- **WHEN** a contact has 3 incomes and 2 expenses linked to it
- **THEN** its read shows an income count of 3 and an expense count of 2

#### Scenario: Unlinked contact
- **WHEN** a contact has no linked incomes or expenses
- **THEN** both counts are 0

#### Scenario: Entries without a link are not counted
- **WHEN** an income carries a client name equal to a contact's name but no link to it
- **THEN** it is not counted for that contact

### Requirement: Deleting a contact keeps the entries linked to it
The system SHALL allow a contact to be deleted while incomes or expenses are linked to it, and SHALL keep those entries with every value unchanged apart from the cleared link.

#### Scenario: Delete a linked contact
- **WHEN** a contact with a linked income and a linked expense is deleted
- **THEN** the contact is gone and the income and expense remain, with a null contact link and their client or provider name, tax id, amounts and other values unchanged

#### Scenario: Reports unchanged by deletion
- **WHEN** a contact with linked incomes is deleted
- **THEN** every report total is the same as before the deletion

#### Scenario: Delete leaves other entities alone
- **WHEN** a contact is deleted
- **THEN** no entry of any other contact or entity is modified

### Requirement: A contact can carry an address
The system SHALL let a contact carry an optional address, free text that may span several lines, SHALL return it on read, and SHALL NOT use it as an entry default or change entries linked to the contact when it changes.

#### Scenario: Address stored
- **WHEN** a contact is created with a two-line address
- **THEN** it is returned with its line breaks, after trimming surrounding whitespace

#### Scenario: Created without an address
- **WHEN** a contact is created without an address
- **THEN** the address is returned as empty

#### Scenario: Address cleared
- **WHEN** a contact is patched with a null address
- **THEN** the address is empty afterwards and the other fields are unchanged

#### Scenario: Changing the address leaves incomes alone
- **WHEN** the address of a contact linked to incomes is changed
- **THEN** each income keeps the client address it was saved with
