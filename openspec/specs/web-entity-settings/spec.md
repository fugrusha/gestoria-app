# web-entity-settings Specification

## Purpose

Gives the user a settings page for the selected legal entity where they correct its identity, enter the details printed on invoices, and delete the entity behind a deliberate confirmation.

## Requirements

### Requirement: The settings page is reached from the entity switcher
The system SHALL offer a Settings item in the entity switcher menu that opens the settings page of the selected entity, and SHALL render that page only once the user's entities have loaded.

#### Scenario: Opening settings
- **WHEN** the user opens the switcher menu and chooses Settings
- **THEN** the settings page for the selected entity opens, showing that entity's current values

#### Scenario: Switching entity while on settings
- **WHEN** the user selects a different entity from the switcher while on the settings page
- **THEN** the page shows the newly selected entity's values and none of the previous entity's

#### Scenario: Settings needs an entity
- **WHEN** a signed-in user who owns no entity opens the settings address
- **THEN** they see the create-your-first-entity state, not the settings page

### Requirement: Identity and invoice details can be edited
The system SHALL let the user edit the entity's name, NIF, CNAE code, IAE epígrafe, address, email and phone on the settings page, SHALL send the values to the backend when the form is saved, and SHALL show no IBAN field: bank accounts are kept on their own screen.

#### Scenario: Prefilled form
- **WHEN** the settings page opens for an entity that has a name, NIF and address
- **THEN** those fields show their stored values and the empty optional fields are blank

#### Scenario: Saving changes
- **WHEN** the user changes the NIF and the address and saves
- **THEN** the backend receives the new values, the page shows that the entity was saved, and the switcher shows the new NIF without a reload

#### Scenario: Clearing an optional field
- **WHEN** the user empties the phone field of an entity that has a phone and saves
- **THEN** the phone is empty afterwards

#### Scenario: Address keeps its lines
- **WHEN** the user enters an address on three lines and saves
- **THEN** reopening the page shows the three lines

#### Scenario: Name and NIF are required
- **WHEN** the user empties the name or the NIF and tries to save
- **THEN** the form shows that the field is required and nothing is sent

#### Scenario: Rejected values
- **WHEN** the backend rejects the saved values
- **THEN** the form stays open with the user's input intact and the rejection shown

#### Scenario: No IBAN field
- **WHEN** the settings page is open
- **THEN** it shows no IBAN field and saving sends no IBAN

### Requirement: The IVA and IRPF regimes are not offered
The system SHALL NOT show or change the entity's IVA regime or IRPF regime on the settings page.

#### Scenario: No regime fields
- **WHEN** the settings page is open
- **THEN** it shows no IVA or IRPF regime field and saving does not send either value

### Requirement: Deleting an entity needs a typed confirmation
The system SHALL offer Delete entity on the settings page, and SHALL open a confirmation that states how many incomes, expenses, assets, contacts and bank accounts will be deleted and enables the Delete button only while the typed text equals the entity's name.

#### Scenario: Counts shown
- **WHEN** the user chooses Delete entity for an entity holding 3 incomes, 2 expenses, 1 asset, 4 contacts and 2 bank accounts
- **THEN** the confirmation states those five numbers and that the deletion cannot be undone

#### Scenario: Counts are current
- **WHEN** the user adds an income and then opens the confirmation in the same session
- **THEN** the income count includes the new income

#### Scenario: Delete disabled until the name matches
- **WHEN** the typed text is empty, partial or differs in letter case from the entity's name
- **THEN** the Delete button is disabled

#### Scenario: Name matches
- **WHEN** the typed text, ignoring surrounding spaces, equals the entity's name exactly
- **THEN** the Delete button is enabled

#### Scenario: Cancelling
- **WHEN** the user cancels the confirmation
- **THEN** nothing is deleted and the settings page is unchanged

#### Scenario: Deletion fails
- **WHEN** the backend rejects the deletion
- **THEN** the confirmation stays open with the failure shown and the entity remains

### Requirement: After a deletion the user lands on a usable screen
The system SHALL leave the settings page once the entity is deleted: to the gastos screen of another entity when the user has one, or to the create-your-first-entity state when none remains.

#### Scenario: Another entity remains
- **WHEN** a user with two entities deletes the selected one
- **THEN** they land on the gastos screen of the remaining entity, which is selected

#### Scenario: Last entity deleted
- **WHEN** a user deletes their only entity
- **THEN** they see the create-your-first-entity state

### Requirement: The settings page is available in Spanish and English
The system SHALL show every label, hint, message and confirmation text of the settings page in the user's chosen language, keeping fiscal terms such as NIF, CNAE, IAE and IBAN as they are.

#### Scenario: Spanish copy
- **WHEN** the language is Spanish and the settings page is open
- **THEN** its labels, buttons and the delete confirmation read in Spanish

#### Scenario: English copy
- **WHEN** the language is English
- **THEN** the same texts read in English

### Requirement: Activity details can be edited
The system SHALL let the user edit the entity's activity code and activity type on the settings page as optional short text, SHALL send them with the other values when the form is saved, and SHALL send an emptied one as null.

#### Scenario: Prefilled form
- **WHEN** the settings page opens for an entity stored with activity code "A" and activity type "05"
- **THEN** those fields show "A" and "05", and for an entity without them they are blank

#### Scenario: Saving changes
- **WHEN** the user enters activity code "A" and activity type "05" and saves
- **THEN** the backend receives both values, the page shows that the entity was saved, and reopening the page shows them

#### Scenario: Clearing an activity field
- **WHEN** the user empties the activity type of an entity that has one and saves
- **THEN** the request sends a null activity type and it is empty afterwards

#### Scenario: Fields are optional
- **WHEN** the user saves an entity with both activity fields empty
- **THEN** the form is submitted and nothing is reported as missing

#### Scenario: Too long
- **WHEN** the backend responds 422 because an activity value exceeds 5 characters
- **THEN** the form stays open with the user's input intact and the rejection shown

#### Scenario: Spanish and English copy
- **WHEN** the language is Spanish or English and the settings page is open
- **THEN** the labels and hints of the activity fields read in that language
