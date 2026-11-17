# Spec Delta

## ADDED Requirements

### Requirement: An ingreso or gasto can be copied into a new entry
The system SHALL offer a Copy action on each row of the ingresos and gastos lists and on the edit page of an ingreso and of a gasto, which opens the create page prefilled from that entry. The create page SHALL be addressed as `/ingresos/nuevo?copy=` or `/gastos/nuevo?copy=` followed by the source entry's id.

#### Scenario: Copy from the list
- **WHEN** the user chooses Copy on a gasto row
- **THEN** the browser goes to `/gastos/nuevo` with that gasto's id as `copy`, and the create form shows values taken from it

#### Scenario: Copy from the edit page
- **WHEN** the user chooses Copy on the edit page of an ingreso
- **THEN** the create page of a new ingreso opens prefilled from that ingreso

#### Scenario: Nothing is saved by copying
- **WHEN** the user opens a copy and leaves without saving
- **THEN** no request creating or changing an entry was sent, and the source entry is unchanged

#### Scenario: Saved as a new entry
- **WHEN** the user saves a copy
- **THEN** a new entry is created, the list shows it beside the source, and the source keeps its values

#### Scenario: Other ledgers unchanged
- **WHEN** the user looks at the contactos or bienes lists
- **THEN** their rows offer no Copy action

### Requirement: The entry to copy is loaded by its id
The system SHALL load the source of a copy from the selected entity's route by the id in the URL, SHALL show a loading state until it arrives and no form that could be saved without it, SHALL show a not-found state with a link to the list when the id belongs to no entry of the selected entity or is not a valid id, and an error with a retry on any other failure.

#### Scenario: Opened by URL
- **WHEN** the user opens `/gastos/nuevo?copy=` followed by the id of a gasto of the selected entity directly, or reloads the page
- **THEN** the create form shows the values copied from that gasto without going through the list first

#### Scenario: Loading
- **WHEN** the source is being fetched
- **THEN** a loading indicator is shown and no empty form is shown

#### Scenario: Source of another entity
- **WHEN** the id is that of an entry of another legal entity of the same user
- **THEN** a not-found state is shown with a link to the list, and no form

#### Scenario: Malformed id
- **WHEN** the `copy` value is not a valid id
- **THEN** a not-found state is shown, and no form

#### Scenario: Load failure
- **WHEN** the source cannot be loaded for another reason
- **THEN** an error is shown with a retry, and no form

#### Scenario: No copy parameter
- **WHEN** the user opens `/ingresos/nuevo` without `copy`
- **THEN** the create form is empty and behaves as before

### Requirement: Copying keeps the list's filter and sort
The system SHALL return to the list with its filter and sort as the user left them after a copy is saved or cancelled, as it does after any form page.

#### Scenario: Round trip
- **WHEN** the user filters the ingresos by "acme", chooses Copy on a row, and saves the copy
- **THEN** the list shows with the filter "acme" applied

### Requirement: An unchanged copy is not an unsaved change
The system SHALL NOT ask for confirmation when the user leaves a copy page in which they have typed nothing, and SHALL ask when they have changed a field or picked a contact, as on any create page.

#### Scenario: Left untouched
- **WHEN** the user opens a copy and chooses Cancel without typing
- **THEN** the browser returns to the list with no confirmation

#### Scenario: Left after typing
- **WHEN** the user opens a copy, changes the base amount and chooses Cancel
- **THEN** the confirmation to leave is asked

### Requirement: A copy page does not outlive its entity
The system SHALL return to the list of the same ledger when the selected legal entity changes while a copy page is open, without confirmation.

#### Scenario: Switching entity on a copy page
- **WHEN** the user switches legal entity while a copy of an ingreso is open
- **THEN** the ingresos list of the newly selected entity is shown, and nothing of the source is carried into it

### Requirement: Copying is available in Spanish and English
The system SHALL show the Copy action, its accessible name, and the title of a copy page in the language chosen for the browser.

#### Scenario: Spanish
- **WHEN** the language is Spanish and the user looks at a row of the gastos list
- **THEN** the Copy action's label and tooltip are in Spanish

#### Scenario: English
- **WHEN** the language is English
- **THEN** the same texts read in English and no raw translation key appears
