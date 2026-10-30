# Spec Delta

## MODIFIED Requirements

### Requirement: Assets record a manual annual amortization
The system SHALL store each asset's acquisition date, acquisition cost, a manually entered annual amortization amount, without computing it from coefficient tables, and an amortization method chosen from a fixed list of monthly, quarterly or full year, defaulting to monthly.

#### Scenario: Manual amount is stored as given
- **WHEN** an asset is created with annual amortization 200.00
- **THEN** the system returns 200.00 and does not recompute it

#### Scenario: Default method is monthly
- **WHEN** an asset is created without an amortization method
- **THEN** it is stored and returned with the monthly method

#### Scenario: Method chosen explicitly
- **WHEN** an asset is created or patched with the quarterly or full-year method
- **THEN** the system stores and returns that method

#### Scenario: Unknown method
- **WHEN** an asset is created or patched with a method outside the fixed list
- **THEN** the system responds 422 and stores nothing

#### Scenario: Existing assets keep working
- **WHEN** assets stored before amortization methods existed are read
- **THEN** each is returned with the monthly method

## ADDED Requirements

### Requirement: Asset values are validated
The system SHALL reject an asset whose acquisition cost is not above zero, whose annual amortization is negative, or whose annual amortization exceeds its acquisition cost, judged on the values the asset would have after the request.

#### Scenario: Non-positive cost on create
- **WHEN** an asset is created with acquisition cost 0.00 or less
- **THEN** the system responds 422 and stores nothing

#### Scenario: Negative amortization
- **WHEN** an asset is created or patched with a negative annual amortization
- **THEN** the system responds 422 and stores nothing

#### Scenario: Amortization above cost
- **WHEN** an asset is created with annual amortization greater than its acquisition cost
- **THEN** the system responds 422 and stores nothing

#### Scenario: Patch judged against stored values
- **WHEN** an asset with cost 1000.00 is patched with only an annual amortization of 1500.00
- **THEN** the system responds 422 and the stored asset is unchanged

#### Scenario: Zero amortization allowed
- **WHEN** an asset is created with annual amortization 0.00
- **THEN** the system accepts it
