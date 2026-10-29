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
The system SHALL accept only the predefined expense categories and SHALL reject any other value.

#### Scenario: Unknown category
- **WHEN** an expense is created with a category outside the picklist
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
The system SHALL store each asset's acquisition date, acquisition cost and a manually entered annual amortization amount, without computing it from coefficient tables.

#### Scenario: Manual amount is stored as given
- **WHEN** an asset is created with annual amortization 200.00
- **THEN** the system returns 200.00 and does not recompute it
