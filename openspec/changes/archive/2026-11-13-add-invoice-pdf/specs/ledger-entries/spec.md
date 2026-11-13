# Spec Delta

## ADDED Requirements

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
