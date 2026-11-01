# Spec Delta

## ADDED Requirements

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
