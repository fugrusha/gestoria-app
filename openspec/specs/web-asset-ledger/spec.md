# web-asset-ledger Specification

## Purpose

Lets a user keep the selected entity's Libro de Bienes de Inversión from the browser: see its assets, and add, correct and remove them, choosing how each one's annual amortization is spread over the acquisition year, with exact money amounts.

## Requirements

### Requirement: Assets of the selected entity are listed
The system SHALL show the selected entity's assets in a list with acquisition date, description, acquisition cost, annual amortization and amortization method, and SHALL show an empty state when there are none.

#### Scenario: List shown
- **WHEN** a user opens bienes for an entity that has assets
- **THEN** each asset appears with its acquisition date, description, acquisition cost, annual amortization and amortization method, the amounts exactly as returned by the backend

#### Scenario: No assets yet
- **WHEN** the selected entity has no assets
- **THEN** the list shows an empty state with a way to add the first one

#### Scenario: Loading
- **WHEN** the assets are being fetched
- **THEN** a loading indicator is shown and neither an empty state nor amounts are shown

#### Scenario: Load failure
- **WHEN** the assets cannot be loaded
- **THEN** the screen shows an error with a way to retry and does not present an empty list as if there were no data

### Requirement: The assets list can be filtered and sorted
The system SHALL let the user filter the list by text and sort it by column, without changing any displayed amount.

#### Scenario: Filter by text
- **WHEN** the user types part of an asset's description
- **THEN** only the assets containing that text are listed, and a message says so when none match

#### Scenario: Sort by cost
- **WHEN** the user sorts by acquisition cost
- **THEN** the rows are ordered numerically by that amount and each amount is still shown exactly as the backend returned it

### Requirement: Assets can be created
The system SHALL let the user create an asset with description, acquisition date, acquisition cost, annual amortization amount and amortization method, and SHALL show the stored result in the list.

#### Scenario: Create with required fields
- **WHEN** the user fills description, acquisition date, acquisition cost and annual amortization and submits without choosing a method
- **THEN** the asset is created with the monthly method and appears in the list

#### Scenario: Create with a chosen method
- **WHEN** the user also chooses the quarterly method
- **THEN** the created asset is stored and listed with the quarterly method

#### Scenario: Missing required input
- **WHEN** the user submits without a description, acquisition date, acquisition cost or annual amortization
- **THEN** the form is not submitted and indicates which fields are missing

#### Scenario: Backend rejects the data
- **WHEN** the backend responds 422 to a create or update
- **THEN** the form stays open with the user's input intact and the rejection is shown

### Requirement: Amortization method uses the backend's fixed choices
The system SHALL offer exactly the amortization methods the backend accepts, SHALL describe in plain words what each one does, and SHALL NOT allow a free-text value.

#### Scenario: Method choices
- **WHEN** the user opens the amortization method input
- **THEN** it lists the backend's methods and nothing else, each with a short description of how it treats the acquisition year, and monthly is preselected when creating

#### Scenario: Backend gains a method
- **WHEN** the backend's amortization methods change and the generated API types are regenerated
- **THEN** the input reflects the new set without a separate hand-maintained list of values

### Requirement: The screen states how assets are used
The system SHALL tell the user on the assets screen that the annual amortization of these assets counts in Modelo 130, that the same depreciation should not also be entered as a gasto, and that the purchase of an asset is entered as a gasto with its amortization so that its IVA reaches Modelo 303.

#### Scenario: Note shown
- **WHEN** a user opens bienes, whether or not the entity has assets
- **THEN** a note states that these amortizations are included in Modelo 130 and should not be duplicated as gastos in the amortization accounts 680, 681 and 682

#### Scenario: Purchase note shown
- **WHEN** a user opens bienes, whether or not the entity has assets
- **THEN** the note also states that an asset entered here on its own carries no IVA into Modelo 303, and that a purchase with deductible IVA is entered in gastos as amortized

### Requirement: Asset values are validated before submitting
The system SHALL require an acquisition cost above zero and an annual amortization that is neither negative nor above the acquisition cost, and SHALL show the problem on the field instead of submitting.

#### Scenario: Zero or negative cost
- **WHEN** the user enters an acquisition cost of 0 or less
- **THEN** the form is not submitted and the cost field shows an error

#### Scenario: Amortization above cost
- **WHEN** the user enters an annual amortization greater than the acquisition cost
- **THEN** the form is not submitted and the amortization field shows an error

#### Scenario: Zero amortization allowed
- **WHEN** the user enters an annual amortization of 0 for an asset that does not depreciate
- **THEN** the form is accepted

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

### Requirement: Money is never handled as a floating-point number
The system SHALL send and receive asset amounts as decimal strings and SHALL display them exactly as returned, to the cent.

#### Scenario: Request payload
- **WHEN** an asset with acquisition cost 1200.00 and annual amortization 300.00 is saved
- **THEN** the request body carries both as strings, not JSON numbers

#### Scenario: Locale input
- **WHEN** the user types an amount with a comma as decimal separator
- **THEN** the amount is accepted and sent in the backend's dot-decimal string format with its digits unchanged

#### Scenario: Unparseable amount
- **WHEN** the user types text that is not a valid amount
- **THEN** the form is not submitted and the field shows an error

### Requirement: Assets stay within the selected entity
The system SHALL only request and modify assets through the selected entity's route and SHALL show a not-found state when the backend responds 404 for an entity or asset.

#### Scenario: Entity no longer reachable
- **WHEN** the backend responds 404 for the selected entity's assets
- **THEN** the screen shows a not-found state and does not display another entity's data

#### Scenario: Switching entity
- **WHEN** the user switches legal entity while viewing bienes
- **THEN** the assets of the newly selected entity are shown and a slow response for the previous entity never replaces them

### Requirement: Bienes is reachable from the main navigation
The system SHALL offer a Bienes link in the main navigation for signed-in users and SHALL serve the screen at `/bienes` behind the same session and entity gate as gastos and ingresos.

#### Scenario: Navigate to assets
- **WHEN** a signed-in user with a selected entity follows the Bienes link
- **THEN** the assets screen opens and the link is marked as the current page

#### Scenario: Signed out
- **WHEN** a visitor without a session opens `/bienes`
- **THEN** they are sent to the sign-in page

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
