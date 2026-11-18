# legal-entity Specification

## Purpose

Defines what a legal entity stores, how its owner changes or removes it through the API, and what it reports about its contents, including the invoice details that issued invoices print.

## Requirements

### Requirement: Legal entities belong to their owner
The system SHALL list, read, update, summarise and delete a legal entity only for the user who owns it, and SHALL answer 404 for another user's entity exactly as for one that does not exist.

#### Scenario: Only own entities are listed
- **WHEN** a user lists their entities while another user also owns entities
- **THEN** the list contains only the first user's entities

#### Scenario: Another user's entity is indistinguishable from a missing one
- **WHEN** a user reads, updates, summarises or deletes an entity owned by someone else
- **THEN** the system responds 404 and changes nothing

### Requirement: An entity stores optional invoice details
The system SHALL let a legal entity carry an address (free text, possibly several lines), an email and a phone number, each optional and empty by default, SHALL return them on read, and SHALL carry no IBAN: bank details live in the entity's bank accounts.

#### Scenario: Created without invoice details
- **WHEN** an entity is created with only a name and NIF
- **THEN** it is stored and returned with the three invoice details empty

#### Scenario: Invoice details set
- **WHEN** an entity is created or updated with an address, email and phone
- **THEN** each is stored as given, after trimming surrounding whitespace, and returned on read

#### Scenario: Multi-line address
- **WHEN** an address containing line breaks is stored
- **THEN** it is returned with its line breaks intact

#### Scenario: Clearing an invoice detail
- **WHEN** an update sends an invoice detail as null
- **THEN** that detail is empty afterwards and the other fields are unchanged

#### Scenario: No IBAN on the entity
- **WHEN** an entity is read
- **THEN** the response has no IBAN field, and an IBAN sent on create or update is not stored on the entity

### Requirement: An entity's identity can be corrected
The system SHALL let the owner update an entity's name, NIF, CNAE code and IAE epígrafe, applying only the fields sent.

#### Scenario: NIF corrected
- **WHEN** the owner updates an entity's NIF
- **THEN** the entity is returned with the new NIF and its incomes, expenses, assets and contacts are unchanged

#### Scenario: Partial update
- **WHEN** an update sends only the phone number
- **THEN** only the phone number changes

### Requirement: Required identity fields cannot be cleared
The system SHALL reject an update that sets an entity's name or NIF to null with 422 and SHALL leave the stored entity unchanged.

#### Scenario: Null name
- **WHEN** an update sends the name as null
- **THEN** the system responds 422 and the stored name is unchanged

#### Scenario: Null NIF
- **WHEN** an update sends the NIF as null
- **THEN** the system responds 422 and the stored NIF is unchanged

### Requirement: An entity reports what it contains
The system SHALL return, for an owned entity, the number of incomes, expenses, assets, contacts and bank accounts it holds.

#### Scenario: Counts of an entity with data
- **WHEN** an entity holding 3 incomes, 2 expenses, 1 asset, 4 contacts and 2 bank accounts is summarised
- **THEN** the counts returned are 3, 2, 1, 4 and 2

#### Scenario: Empty entity
- **WHEN** an entity with no ledger rows, contacts or bank accounts is summarised
- **THEN** all five counts are 0

#### Scenario: Counts are the entity's own
- **WHEN** two entities of the same user hold different numbers of incomes or bank accounts
- **THEN** each summary counts only its own entity's rows

### Requirement: Deleting an entity removes everything it owns
The system SHALL delete an owned entity together with its incomes, expenses, assets, contacts and bank accounts, answer 204, and leave other entities, of the same or other users, untouched.

#### Scenario: Entity and its data removed
- **WHEN** an entity with incomes, expenses, assets, contacts and bank accounts is deleted
- **THEN** the response is 204, a later read answers 404 and none of its rows remain

#### Scenario: Entity with an asset linked to a gasto
- **WHEN** an entity that has an asset pointing at one of its gastos is deleted
- **THEN** the deletion succeeds and neither the asset nor the gasto remains

#### Scenario: Other entities unaffected
- **WHEN** one of a user's two entities is deleted
- **THEN** the other entity and all its rows, bank accounts included, are unchanged

### Requirement: An entity stores optional activity details
The system SHALL let a legal entity carry an activity code and an activity type, each short text of at most 5 characters, optional and empty by default, SHALL return them on read, and SHALL read nothing from them for any report.

#### Scenario: Created without activity details
- **WHEN** an entity is created with only a name and NIF
- **THEN** it is stored and returned with both activity details empty

#### Scenario: Activity details set
- **WHEN** an entity is created or updated with activity code " A " and activity type "05"
- **THEN** they are stored after trimming surrounding whitespace and returned as "A" and "05"

#### Scenario: Clearing an activity detail
- **WHEN** an update sends the activity type as null
- **THEN** it is empty afterwards and the other fields are unchanged

#### Scenario: Blank value
- **WHEN** an entity is updated with an activity code of only spaces
- **THEN** it is stored as empty and returned as null

#### Scenario: Value too long
- **WHEN** an entity is created or updated with an activity code or type of more than 5 characters
- **THEN** the system responds 422 and stores nothing

#### Scenario: Partial update
- **WHEN** an update sends only the activity code
- **THEN** only the activity code changes

#### Scenario: Existing entities keep working
- **WHEN** entities stored before activity details existed are read
- **THEN** each is returned with both activity details empty and every other value unchanged

#### Scenario: Reports are unaffected
- **WHEN** an entity's activity details are set or changed
- **THEN** no report total or computed amount changes
