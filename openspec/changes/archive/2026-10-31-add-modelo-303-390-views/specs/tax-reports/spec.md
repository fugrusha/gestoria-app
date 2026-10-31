# Spec Delta

## ADDED Requirements

### Requirement: Modelo 303 reports the total soportado base
The system SHALL report, for the quarter, the total taxable base of IVA soportado as the sum of the full base amounts of the entity's taxable expenses, alongside the total deductible soportado cuota.

#### Scenario: Sum across rates
- **WHEN** the quarter has taxable expenses at 21 % with base 400.00 and at 10 % with base 200.00
- **THEN** the total soportado base is 600.00

#### Scenario: Partially deductible expense
- **WHEN** an expense has base 100.00, IVA 21 % and deductible percentage 50 %
- **THEN** its full base of 100.00 is counted in the total soportado base and its deductible cuota is 10.50

#### Scenario: Non-taxable expenses excluded
- **WHEN** the quarter has an exempt, non-subject or reverse-charge expense with base 300.00
- **THEN** the total soportado base does not include it

#### Scenario: No expenses
- **WHEN** the quarter has no taxable expenses
- **THEN** the total soportado base is 0.00

### Requirement: Modelo 390 reports the annual total soportado base
The system SHALL report, for the year, the total soportado base as the sum of the four quarterly Modelo 303 total soportado bases, and SHALL include each quarter's own value in its quarterly Modelo 303.

#### Scenario: Four quarters summed
- **WHEN** the four quarterly total soportado bases are 100.00, 0.00, 250.00 and 50.00
- **THEN** the annual total soportado base is 400.00

#### Scenario: Quarterly values present
- **WHEN** Modelo 390 is requested for a year
- **THEN** each of its four quarterly summaries carries its own total soportado base
