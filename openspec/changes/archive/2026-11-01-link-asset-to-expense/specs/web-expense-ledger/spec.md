# Spec Delta

## ADDED Requirements

### Requirement: A gasto can be created together with its amortization
The system SHALL offer, in the create gasto dialog, a choice that the purchase is amortized, SHALL then ask for the annual amortization amount, the amortization method and the start of depreciation, and SHALL save the gasto and its asset in one request.

#### Scenario: Toggle off
- **WHEN** the user creates a gasto without choosing that it is amortized
- **THEN** the request carries no asset details and the gasto is created as before

#### Scenario: Toggle on
- **WHEN** the user chooses that the purchase is amortized
- **THEN** the dialog shows the annual amortization, the method, preselected as monthly, and the start of depreciation, which shows the gasto's date until changed

#### Scenario: Saved together
- **WHEN** the user saves a gasto with base 1500.00 that is amortized at 300.00 a year
- **THEN** one request carries the gasto and the amortization amounts as strings, and the new asset appears in bienes with cost 1500.00

#### Scenario: Amortization required
- **WHEN** the user chooses that the purchase is amortized and leaves the annual amortization empty
- **THEN** the form is not submitted and the field shows an error

#### Scenario: Amortization above the base
- **WHEN** the annual amortization is greater than the base amount
- **THEN** the form is not submitted and the amortization field shows an error

#### Scenario: Backend rejects the data
- **WHEN** the backend responds 422 to the combined request
- **THEN** the dialog stays open with the user's input intact and the rejection is shown

### Requirement: The amortization choice is offered only for purchases that qualify
The system SHALL offer the amortized choice only while the gasto is taxable, 100 % deductible and outside the amortizaciones category, and SHALL explain what to do with a purchase whose IVA is not fully deductible.

#### Scenario: Qualifying gasto
- **WHEN** the gasto is taxable, 100 % deductible and in the material_oficina category
- **THEN** the amortized choice is available

#### Scenario: Partly deductible
- **WHEN** the user sets the deductible percentage to 50
- **THEN** the amortized choice is unavailable and a note says that a purchase whose IVA is not deductible, for example because it is also used privately at the same time, is entered in bienes with its cost including IVA

#### Scenario: Choice dropped when the gasto stops qualifying
- **WHEN** the user has chosen that the purchase is amortized and then changes the operation type to exempt
- **THEN** the choice is cleared and the request carries no asset details

#### Scenario: Amortizaciones category
- **WHEN** the user picks the amortizaciones category
- **THEN** the amortized choice is unavailable

### Requirement: A gasto that has an asset says so
The system SHALL mark in the gastos list a gasto that has an asset, SHALL tell the user in its edit dialog that its price is deducted through the asset's amortization, and SHALL NOT offer the amortized choice when editing.

#### Scenario: Marked in the list
- **WHEN** a user opens gastos and a gasto has an asset id
- **THEN** its row shows that it is amortized, and a gasto without one shows no such mark

#### Scenario: Edit dialog note
- **WHEN** the user opens a gasto that has an asset for editing
- **THEN** the dialog states that its price counts in Modelo 130 through the amortization in bienes and its IVA in Modelo 303

#### Scenario: No choice when editing
- **WHEN** the user opens any existing gasto for editing
- **THEN** no amortized choice is offered and the request on saving carries no asset details

#### Scenario: Base edited
- **WHEN** the user changes the base of a gasto that has an asset and saves
- **THEN** the list shows the new base, and bienes shows the asset with the new cost

#### Scenario: Deleting is refused
- **WHEN** the user confirms deletion of a gasto that has an asset and the backend responds 409
- **THEN** the gasto stays in the list and a message says to delete its asset in bienes first
