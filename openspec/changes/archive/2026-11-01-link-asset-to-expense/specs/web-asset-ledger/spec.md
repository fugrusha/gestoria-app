# Spec Delta

## ADDED Requirements

### Requirement: A linked asset is marked and its cost is read-only
The system SHALL mark in the assets list an asset that has a gasto as its invoice, SHALL show its cost as returned by the backend, and SHALL NOT let the user edit that cost on the asset, pointing instead to the gastos screen.

#### Scenario: Linked asset marked
- **WHEN** a user opens bienes and an asset has a gasto id
- **THEN** its row shows that it comes from a gasto, and an asset without one shows no such mark

#### Scenario: Cost not editable
- **WHEN** the user opens a linked asset for editing
- **THEN** the acquisition cost shows the stored value, cannot be changed, and a note says it follows the gasto's base and is edited from gastos

#### Scenario: Other fields editable
- **WHEN** the user changes the annual amortization, the method or the acquisition date of a linked asset and saves
- **THEN** the list shows the new values and the request does not carry the cost

#### Scenario: Standalone asset unchanged
- **WHEN** the user opens an asset without a gasto for editing
- **THEN** the acquisition cost is editable as before

## MODIFIED Requirements

### Requirement: The screen states how assets are used
The system SHALL tell the user on the assets screen that the annual amortization of these assets counts in Modelo 130, that the same depreciation should not also be entered as a gasto, and that the purchase of an asset is entered as a gasto with its amortization so that its IVA reaches Modelo 303.

#### Scenario: Note shown
- **WHEN** a user opens bienes, whether or not the entity has assets
- **THEN** a note states that these amortizations are included in Modelo 130 and should not be duplicated as gastos in the amortizaciones category

#### Scenario: Purchase note shown
- **WHEN** a user opens bienes, whether or not the entity has assets
- **THEN** the note also states that an asset entered here on its own carries no IVA into Modelo 303, and that a purchase with deductible IVA is entered in gastos as amortized

### Requirement: Assets can be edited and deleted
The system SHALL let the user edit any field of an existing asset except the cost of a linked one, and delete an asset after confirming, and SHALL warn in the confirmation that removing it changes the Modelo 130 figures of past quarters.

#### Scenario: Edit
- **WHEN** the user changes an asset's annual amortization and saves
- **THEN** the list shows the new amount

#### Scenario: Edit pre-fills current values
- **WHEN** the user opens an existing asset for editing
- **THEN** the form shows its current stored values, including its amortization method

#### Scenario: Delete confirmed
- **WHEN** the user confirms deletion of an asset
- **THEN** it disappears from the list

#### Scenario: Delete confirmation warns
- **WHEN** the user asks to delete an asset
- **THEN** the confirmation states that the asset's amortization will no longer count in Modelo 130 for any quarter

#### Scenario: Delete confirmation for a linked asset
- **WHEN** the user asks to delete an asset that has a gasto
- **THEN** the confirmation also states that the gasto stays and will count in Modelo 130 as a current gasto

#### Scenario: Delete cancelled
- **WHEN** the user cancels the delete confirmation
- **THEN** the asset is unchanged

#### Scenario: Delete fails
- **WHEN** the backend rejects the deletion
- **THEN** the asset stays in the list and the failure is shown
