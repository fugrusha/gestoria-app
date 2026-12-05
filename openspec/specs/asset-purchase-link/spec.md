# asset-purchase-link Specification

## Purpose

Lets an asset point at the gasto that is its purchase invoice, so one invoice feeds Modelo 303 through the gasto and Modelo 130 through the asset's amortization, without the price also being deducted as a current gasto.

## Requirements

### Requirement: An asset can link to the gasto that is its invoice
The system SHALL let an asset carry an optional link to a gasto of the same entity, SHALL return it on the asset, and SHALL return on the gasto the id of the asset linked to it, or null when there is none.

#### Scenario: Link stored
- **WHEN** an asset is created with the id of a gasto of the same entity
- **THEN** the asset is returned with that gasto id and the gasto is returned with the asset's id

#### Scenario: Link is optional
- **WHEN** an asset is created without a gasto
- **THEN** it is stored and returned with a null gasto id, and every amount in it is as it was given

#### Scenario: Existing assets keep working
- **WHEN** assets and gastos stored before this link existed are read
- **THEN** each asset is returned with a null gasto id, each gasto with a null asset id, and every value unchanged

### Requirement: A link must point to a gasto of the same entity
The system SHALL reject an asset whose gasto id does not belong to an existing gasto of the entity in the request path.

#### Scenario: Gasto of another entity
- **WHEN** an asset is created or patched with the id of a gasto that belongs to a different entity, even one the user also owns
- **THEN** the system responds 422 and stores nothing

#### Scenario: Unknown gasto
- **WHEN** an asset is created or patched with a gasto id that does not exist
- **THEN** the system responds 422 and stores nothing

### Requirement: A gasto has at most one asset
The system SHALL refuse to link a second asset to a gasto that already has one.

#### Scenario: Second asset for the same gasto
- **WHEN** an asset is created or patched with the id of a gasto that another asset already links to
- **THEN** the system responds 409 and the first link is unchanged

#### Scenario: Asset re-saved with its own link
- **WHEN** a linked asset is patched with its own gasto id
- **THEN** the system accepts it and nothing changes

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

### Requirement: A linked asset keeps its own start of depreciation
The system SHALL store the acquisition date of an asset on the asset, SHALL NOT change it when the gasto's date changes, and SHALL default it to the gasto's date when an asset is created together with its gasto without one.

#### Scenario: Default from the invoice date
- **WHEN** a gasto dated 10 March is created together with an asset that has no acquisition date
- **THEN** the asset is returned with acquisition date 10 March

#### Scenario: Explicit start of depreciation
- **WHEN** the same asset is created with acquisition date 20 March
- **THEN** the asset is returned with acquisition date 20 March and the gasto keeps 10 March

#### Scenario: Invoice date edited
- **WHEN** the date of a gasto that has an asset is patched
- **THEN** the asset's acquisition date is unchanged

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

### Requirement: An existing asset can be linked or unlinked
The system SHALL let a patch of an asset set its gasto id to an eligible gasto or clear it, and SHALL keep the asset's last cost when the link is cleared.

#### Scenario: Link an existing asset
- **WHEN** a standalone asset with cost 1500.00 is patched with the id of an eligible gasto with base 1500.00
- **THEN** it is linked and returned with cost 1500.00

#### Scenario: Cost follows the gasto on linking
- **WHEN** a standalone asset with cost 1815.00 is patched with the id of an eligible gasto with base 1500.00
- **THEN** the asset is returned with acquisition cost 1500.00

#### Scenario: Link cleared
- **WHEN** a linked asset with cost 1500.00 is patched with a null gasto id
- **THEN** it is returned with a null gasto id and cost 1500.00, and the gasto is returned with a null asset id

### Requirement: A gasto with an asset cannot be deleted
The system SHALL refuse to delete a gasto that has an asset, and SHALL leave a gasto in place when only its asset is deleted.

#### Scenario: Delete the gasto
- **WHEN** a gasto that has an asset is deleted
- **THEN** the system responds 409 and both remain

#### Scenario: Delete the asset
- **WHEN** an asset linked to a gasto is deleted
- **THEN** the gasto remains, returned with a null asset id

#### Scenario: Gasto without asset
- **WHEN** a gasto without an asset is deleted
- **THEN** it is deleted as before
