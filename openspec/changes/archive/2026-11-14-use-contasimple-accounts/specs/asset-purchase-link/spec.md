## MODIFIED Requirements

### Requirement: Only a fully deductible taxable gasto outside amortizaciones can have an asset
The system SHALL accept a link only to a gasto whose operation type is taxable, whose deductible percentage is 100 and whose category is not one of the amortization accounts 680, 681 and 682, judged on the values the gasto would have after the request.

#### Scenario: Eligible gasto
- **WHEN** an asset is linked to a taxable gasto at 100 % deductible in category 6293
- **THEN** the system accepts it

#### Scenario: Partly deductible gasto
- **WHEN** an asset is created for a gasto with a deductible percentage of 50
- **THEN** the system responds 422 and stores nothing

#### Scenario: Not taxable
- **WHEN** an asset is created for an exempt, non-subject or reverse-charge gasto
- **THEN** the system responds 422 and stores nothing

#### Scenario: Amortizaciones category
- **WHEN** an asset is created for a gasto in an amortization account, category 680, 681 or 682
- **THEN** the system responds 422 and stores nothing

#### Scenario: Editing the gasto afterwards
- **WHEN** a gasto that has an asset is patched to 50 % deductible, to a non-taxable type or to category 680, 681 or 682
- **THEN** the system responds 422 and the gasto is unchanged

### Requirement: A gasto and its asset can be created together
The system SHALL let a gasto be created with the amortization details of an asset, SHALL create the two as one operation, and SHALL store neither when either is rejected.

#### Scenario: Both created
- **WHEN** a gasto is created with an annual amortization of 300.00 and the monthly method
- **THEN** the system stores the gasto and an asset linked to it with the gasto's description or provider as its description, cost equal to the base, and returns the gasto with the asset's id

#### Scenario: Asset rejected
- **WHEN** a gasto is created together with an annual amortization above its base
- **THEN** the system responds 422 and neither the gasto nor an asset is stored

#### Scenario: Gasto rejected
- **WHEN** a gasto in category 681 is created together with asset details
- **THEN** the system responds 422 and neither is stored

#### Scenario: Gasto without asset details
- **WHEN** a gasto is created without asset details
- **THEN** it is stored with no asset, as before
