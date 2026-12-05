# Spec Delta

## MODIFIED Requirements

### Requirement: A linked asset's cost is the invoice base
The system SHALL set the acquisition cost of an asset linked to a gasto to that gasto's euro base amount, SHALL keep it equal when the euro base changes, including changes derived from a USD amount or exchange rate, and SHALL reject a different cost supplied for a linked asset. Annual amortization SHALL remain a euro amount entered by the user.

#### Scenario: Cost taken from the gasto
- **WHEN** an asset is created for a gasto with euro base 1500.00 and no cost
- **THEN** the asset is returned with acquisition cost 1500.00

#### Scenario: Cost supplied and equal
- **WHEN** an asset is created for a gasto with euro base 1500.00 and cost 1500.00
- **THEN** the system accepts it

#### Scenario: Cost supplied and different
- **WHEN** an asset is created for a gasto with euro base 1500.00 and cost 1815.00, or a linked asset is patched with a different cost
- **THEN** the system responds 422 and stores nothing

#### Scenario: Base edited
- **WHEN** the euro base of a gasto that has an asset is patched from 1500.00 to 1400.00
- **THEN** the asset is returned with acquisition cost 1400.00

#### Scenario: Cost on a standalone asset
- **WHEN** an asset without a gasto is created without a cost
- **THEN** the system responds 422 and stores nothing

#### Scenario: USD invoice cost
- **WHEN** an eligible USD service gasto has original amount 1000.00 and converted base 922.51 and is linked to an asset
- **THEN** the asset's acquisition cost is 922.51 EUR, not 1000.00

#### Scenario: Rate edited
- **WHEN** a linked USD gasto with original amount 1000.00 is patched to rate 1.1000 and its annual amortization remains within the resulting cost
- **THEN** both the gasto's euro base and the asset's cost become 909.09 and the annual amortization remains unchanged in EUR

#### Scenario: Original amount edited
- **WHEN** a linked USD gasto with rate 1.1000 is patched to original amount 2000.00
- **THEN** both the gasto's euro base and the linked asset's cost become 1818.18

#### Scenario: Currency changed
- **WHEN** a linked expense is switched between EUR and USD with valid resulting values
- **THEN** its asset cost equals the resulting euro base and the annual amortization is not converted

#### Scenario: Provenance or expense date edited
- **WHEN** a linked USD gasto is patched only with its expense date, rate date, rate source or description
- **THEN** the linked asset's cost, annual amortization and start date remain unchanged

### Requirement: Editing the base cannot push the amortization above the cost
The system SHALL reject a change to a gasto's euro base that would leave its asset's annual amortization above the new cost, including a change derived from currency, original amount or rate. Rejection SHALL leave both the expense and asset unchanged.

#### Scenario: Base lowered below the amortization
- **WHEN** a gasto's base is patched to 200.00 and its asset's annual amortization is 300.00
- **THEN** the system responds 422 and neither the gasto nor the asset changes

#### Scenario: Rate lowers cost below amortization
- **WHEN** a linked USD gasto with original amount 1000.00 and annual amortization 300.00 EUR is patched to rate 4.0000
- **THEN** the resulting cost 250.00 is rejected with 422, and the original rate, euro base and asset cost are unchanged

#### Scenario: Original amount lowers cost below amortization
- **WHEN** a linked USD gasto is patched to an original amount that converts below its annual amortization
- **THEN** the system responds 422 and neither row changes

### Requirement: A gasto and its asset can be created together
The system SHALL let a gasto be created with the amortization details of an asset, SHALL derive any USD euro base before checking the asset's euro cost and annual amortization, SHALL create the two as one operation, and SHALL store neither when either is rejected.

#### Scenario: Both created
- **WHEN** a gasto is created with an annual amortization of 300.00 and the monthly method
- **THEN** the system stores the gasto and an asset linked to it with the gasto's description or provider as its description, cost equal to the euro base, and returns the gasto with the asset's id

#### Scenario: Asset rejected
- **WHEN** a gasto is created together with an annual amortization above its euro base
- **THEN** the system responds 422 and neither the gasto nor an asset is stored

#### Scenario: Gasto rejected
- **WHEN** a gasto in category 681 is created together with asset details
- **THEN** the system responds 422 and neither is stored

#### Scenario: Gasto without asset details
- **WHEN** a gasto is created without asset details
- **THEN** it is stored with no asset, as before

#### Scenario: USD combined create
- **WHEN** an otherwise eligible USD service gasto is created with original amount 1000.00, rate 1.0840 and annual amortization 300.00 EUR
- **THEN** both rows are stored with euro base and acquisition cost 922.51 and annual amortization 300.00

#### Scenario: Invalid USD snapshot
- **WHEN** a USD gasto with asset details is submitted without a required snapshot field
- **THEN** the system responds 422 and neither row is stored

#### Scenario: Reverse-charge eligibility unchanged
- **WHEN** a reverse-charge USD service gasto is submitted with asset details
- **THEN** the existing eligibility rule rejects the combined create with 422 and neither row is stored
