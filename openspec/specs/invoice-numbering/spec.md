# invoice-numbering Specification

## Purpose

Defines how invoice numbers of an entity's incomes are suggested and kept unique, so each issued invoice can be told apart and numbers follow the year-and-sequence pattern the owner uses.

## Requirements

### Requirement: The next invoice number is suggested from the issue date's year
The system SHALL return, for an owned entity and an issue date, the next invoice number as the last two digits of the date's year followed by a four-digit sequence: one more than the highest sequence among the entity's invoice numbers of exactly that shape for that year, or 0001 when there is none.

#### Scenario: First number of a year
- **WHEN** an entity has no invoice number of the form 26NNNN and the suggestion is requested for an issue date in 2026
- **THEN** the suggestion is 260001

#### Scenario: Next after the highest
- **WHEN** an entity has incomes numbered 260001, 260002 and 260005 and the suggestion is requested for a date in 2026
- **THEN** the suggestion is 260006

#### Scenario: Year comes from the issue date
- **WHEN** the entity's highest 2026 number is 260014 and the suggestion is requested for an issue date of 2 January 2027
- **THEN** the suggestion is 270001

#### Scenario: A manually chosen high number moves the sequence
- **WHEN** an income was saved with number 260100
- **THEN** the next suggestion for 2026 is 260101

#### Scenario: Numbers of other shapes are ignored
- **WHEN** an entity also has incomes numbered 2026-001, A-17, 26001 and 2600001
- **THEN** none of them affects the suggestion

#### Scenario: Deleting the highest number
- **WHEN** the highest 2026 income, 260003, is deleted
- **THEN** the next suggestion for 2026 is 260003 again

#### Scenario: Gap left by a deleted middle number
- **WHEN** income 260002 is deleted while 260001 and 260003 remain
- **THEN** the next suggestion is 260004 and 260002 is not suggested

#### Scenario: Other entities do not count
- **WHEN** another entity of the same or another user holds number 260009
- **THEN** it does not affect this entity's suggestion

#### Scenario: Missing or malformed date
- **WHEN** the suggestion is requested without an issue date or with a value that is not a date
- **THEN** the system responds 422

#### Scenario: Entity access
- **WHEN** the suggestion is requested for another user's entity
- **THEN** the system responds 404, and without a valid token 401

### Requirement: The suggested number is only a suggestion
The system SHALL accept any non-empty invoice number the user supplies, whether or not it matches the suggestion's shape, and SHALL NOT assign or change a number by itself.

#### Scenario: Own number accepted
- **WHEN** an income is created with number A-17
- **THEN** it is stored as A-17

#### Scenario: Suggestion not applied silently
- **WHEN** an income is created without an invoice number
- **THEN** the system responds 422 and stores nothing

#### Scenario: Blank number
- **WHEN** an income is created or updated with an invoice number that is empty or only spaces
- **THEN** the system responds 422 and stores nothing

### Requirement: Invoice numbers are unique within an entity
The system SHALL refuse with 409 an income whose invoice number equals another income's number in the same entity, on create and on update, after trimming surrounding whitespace, and SHALL store nothing in that case.

#### Scenario: Duplicate on create
- **WHEN** an income is created with number 260001 while another income of the entity has it
- **THEN** the system responds 409 and no second income is stored

#### Scenario: Duplicate on update
- **WHEN** an income is updated to number 260001 while a different income of the entity has it
- **THEN** the system responds 409 and the income keeps its previous number

#### Scenario: Keeping its own number
- **WHEN** an income is updated with other fields changed and its own invoice number sent unchanged
- **THEN** the update succeeds

#### Scenario: Whitespace does not make a number different
- **WHEN** an income is created with number "260001 " while another has 260001
- **THEN** the system responds 409, and a stored number never carries leading or trailing spaces

#### Scenario: Same number in another entity
- **WHEN** two different entities each have an income numbered 260001
- **THEN** both are accepted

#### Scenario: Same number, different case
- **WHEN** an entity has an income numbered A-17 and another is created as a-17
- **THEN** both are accepted, since numbers are compared exactly after trimming

#### Scenario: Number freed by deletion
- **WHEN** the income numbered 260004 is deleted
- **THEN** a new income can be created with number 260004

#### Scenario: Two simultaneous creates
- **WHEN** two requests create incomes with the same number in the same entity at the same moment
- **THEN** exactly one is stored and the other receives 409
