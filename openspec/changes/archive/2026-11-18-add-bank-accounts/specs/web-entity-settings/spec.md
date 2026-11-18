# Spec Delta

## MODIFIED Requirements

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
