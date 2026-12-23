## ADDED Requirements

### Requirement: An issued invoice is immutable
The system SHALL refuse with 409 any change to an issued income other than its account category, and its deletion.

#### Scenario: Edit after issuing
- **WHEN** an issued income's base amount is patched
- **THEN** the system responds 409 and the income is unchanged

#### Scenario: Delete after issuing
- **WHEN** an issued income is deleted
- **THEN** the system responds 409

### Requirement: Corrections are rectifying invoices
The system SHALL accept a rectificativa only for an issued income of the same entity and currency, with a type R1 to R4 and a
reason, allow its amounts to be negative, and print the number and date of the corrected invoice and the reason on its PDF.

#### Scenario: Cancellation
- **WHEN** an issued invoice is rectified with the negated base
- **THEN** both count in the reports and net to zero

#### Scenario: Draft original
- **WHEN** the invoice to rectify is not issued
- **THEN** the system responds 409

### Requirement: Rectificativas have their own number series
The system SHALL suggest `R` + year + four-digit sequence for a rectificativa, independent of ordinary invoice numbers.

#### Scenario: Separate sequence
- **WHEN** an entity has 260001 and R260004 and a rectificativa number is requested for 2026
- **THEN** the suggestion is R260005
