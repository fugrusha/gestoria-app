# Spec Delta

## MODIFIED Requirements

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
