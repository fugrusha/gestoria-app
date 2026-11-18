# bank-accounts Specification

## Purpose

Defines the bank accounts a legal entity keeps: an IBAN with an optional label, scoped to the entity, validated and unique, which an ingreso's payment details are chosen from.

## Requirements

### Requirement: Bank accounts are scoped to an owned legal entity
The system SHALL expose bank accounts only under `/entities/{entity_id}/bank-accounts` and SHALL serve them only when the entity belongs to the authenticated user.

#### Scenario: Owner manages bank accounts
- **WHEN** an authenticated user creates, lists, reads, updates or deletes a bank account under an entity they own
- **THEN** the operation succeeds and affects only that entity's bank accounts

#### Scenario: Another user's entity is indistinguishable from a missing one
- **WHEN** an authenticated user calls any bank account route under an entity owned by someone else
- **THEN** the system responds 404, the same as for an entity that does not exist

#### Scenario: Unauthenticated access is rejected
- **WHEN** a request without a valid bearer token targets any bank account route
- **THEN** the system responds 401

#### Scenario: Account id from another entity
- **WHEN** a user requests a bank account id that exists but belongs to a different entity, even one they also own, through the wrong entity's path
- **THEN** the system responds 404

### Requirement: Bank accounts support full lifecycle
The system SHALL support create, list, read, partial update and delete for bank accounts, with an IBAN required and an optional label, and SHALL treat every account as being in euros without storing a currency.

#### Scenario: Create with an IBAN only
- **WHEN** an account is created with just a valid IBAN
- **THEN** it is stored and returned with a null label

#### Scenario: Create with a label
- **WHEN** an account is created with a valid IBAN and the label " Cuenta de impuestos "
- **THEN** the label is stored trimmed as "Cuenta de impuestos"

#### Scenario: Missing IBAN
- **WHEN** an account is created without an IBAN or with an empty one
- **THEN** the system responds 422 and stores nothing

#### Scenario: Blank label
- **WHEN** an account is created or updated with a label of only spaces
- **THEN** the label is stored as empty and returned as null

#### Scenario: Partial update
- **WHEN** only the label of an existing account is patched
- **THEN** only the label changes

#### Scenario: Label cleared
- **WHEN** an account is patched with a null label
- **THEN** the label is empty afterwards and the IBAN is unchanged

#### Scenario: IBAN cannot be null
- **WHEN** an account is patched with a null IBAN
- **THEN** the system responds 422 and the stored IBAN is unchanged

#### Scenario: Label too long
- **WHEN** an account is created or updated with a label of more than 100 characters
- **THEN** the system responds 422 and stores nothing

#### Scenario: Listing
- **WHEN** an entity with several accounts lists them
- **THEN** it receives only its own accounts, ordered by label (accounts without a label last) and then by IBAN

#### Scenario: Delete
- **WHEN** an account is deleted
- **THEN** it no longer appears in listings and a repeat read responds 404

#### Scenario: Deleting leaves invoices alone
- **WHEN** an account is deleted that an income's payment IBAN was copied from
- **THEN** that income and its payment IBAN are unchanged

### Requirement: An IBAN is stored normalised and checked
The system SHALL store a bank account's IBAN without spaces and in upper case, SHALL accept it only when it has two letters, two digits and further letters or digits, 34 characters at most, and passes the mod-97 checksum, and SHALL answer 422 otherwise.

#### Scenario: Normalised on write
- **WHEN** an account is created with the IBAN "es91 2100 0418 4502 0005 1332"
- **THEN** it is stored and returned as "ES9121000418450200051332"

#### Scenario: Wrong checksum
- **WHEN** an account is created with an IBAN whose check digits are wrong
- **THEN** the system responds 422 and stores nothing

#### Scenario: Wrong shape
- **WHEN** an account is created with an IBAN that has punctuation inside, does not start with two letters and two digits, or is longer than 34 characters
- **THEN** the system responds 422 and stores nothing

#### Scenario: Checked again on update
- **WHEN** an account's IBAN is patched to a different, invalid one
- **THEN** the system responds 422 and the stored IBAN is unchanged

#### Scenario: A legacy value can keep its IBAN
- **WHEN** an account whose stored IBAN fails the check, such as one carried over from the entity's former IBAN field, is patched with that same IBAN or only a new label
- **THEN** the update succeeds and the IBAN is unchanged

### Requirement: An IBAN is unique within an entity
The system SHALL reject a second account with the same normalised IBAN in the same entity with 409 on create and on update, and SHALL allow the same IBAN in different entities.

#### Scenario: Duplicate on create
- **WHEN** an account is created with an IBAN an account of the same entity already has, whatever its spaces or letter case
- **THEN** the system responds 409 and stores nothing

#### Scenario: Duplicate on update
- **WHEN** an account's IBAN is patched to the IBAN of another account of the same entity
- **THEN** the system responds 409 and the stored IBAN is unchanged

#### Scenario: Keeping its own IBAN
- **WHEN** an account is patched with its own current IBAN, or only its label changes
- **THEN** the update succeeds

#### Scenario: Same IBAN in another entity
- **WHEN** two entities, of the same or different users, each create an account with the same IBAN
- **THEN** both are stored
