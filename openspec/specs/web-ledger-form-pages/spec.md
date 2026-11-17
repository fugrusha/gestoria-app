# web-ledger-form-pages Specification

## Purpose

Gives the ingreso and gasto forms their own addressable pages, so a form has room for all its fields, survives a reload and the back button, and cannot lose the user's input by accident.

## Requirements

### Requirement: Ingresos and gastos are created and edited on their own pages
The system SHALL serve the create form of an ingreso at `/ingresos/nuevo` and its edit form at `/ingresos/:id`, and the same for gastos at `/gastos/nuevo` and `/gastos/:id`, behind the same session and entity gate as the lists, and SHALL NOT open these forms in a dialog.

#### Scenario: Add from the list
- **WHEN** the user chooses the add button on the ingresos list
- **THEN** the browser goes to `/ingresos/nuevo` and the create form is shown as a page, not over the list

#### Scenario: Edit from the list
- **WHEN** the user chooses edit on a gasto row
- **THEN** the browser goes to `/gastos/` followed by that gasto's id and the edit form shows its stored values

#### Scenario: Signed out
- **WHEN** a visitor without a session opens `/ingresos/nuevo`
- **THEN** they are sent to the sign-in page

#### Scenario: Other ledgers unchanged
- **WHEN** the user adds or edits a contact or a bien
- **THEN** it still opens in a dialog over its list

### Requirement: An existing entry is loaded by its id
The system SHALL load the entry shown on an edit page from the selected entity's route by the id in the URL, SHALL show a loading state until it arrives, and SHALL show a not-found state with a way back to the list when the entry does not exist for the selected entity, and an error with a way to retry on any other failure.

#### Scenario: Opened by URL
- **WHEN** the user opens `/ingresos/` followed by the id of an income of the selected entity directly or reloads the page
- **THEN** the form shows that income's stored values without going through the list first

#### Scenario: Loading
- **WHEN** the entry is being fetched
- **THEN** a loading indicator is shown and no empty form is shown that could be saved over the entry

#### Scenario: Entry not found
- **WHEN** the id belongs to no entry of the selected entity, including an entry of another entity, or is not a valid id at all
- **THEN** a not-found state is shown with a link to the list, and no form

#### Scenario: Load failure
- **WHEN** the entry cannot be loaded for another reason
- **THEN** an error is shown with a retry, and no form

### Requirement: Saving or cancelling returns to the list
The system SHALL return to the entry's list after a successful save and after cancelling, with the list showing the backend's current rows, and SHALL stay on the page with the user's input intact when the save fails.

#### Scenario: Saved
- **WHEN** the user saves a valid new or edited entry
- **THEN** the browser returns to the list, which shows the stored entry with the backend's computed amounts

#### Scenario: Cancelled
- **WHEN** the user cancels a form without changes
- **THEN** the browser returns to the list and nothing is sent

#### Scenario: Save fails
- **WHEN** the backend rejects the save
- **THEN** the page stays, the user's input is intact and the rejection is shown

#### Scenario: Issued then cancelled
- **WHEN** the user marks an income as issued and then leaves the page without saving other changes
- **THEN** the list shows the income as the backend now holds it

### Requirement: Leaving a form with unsaved changes asks first
The system SHALL ask for confirmation before leaving a form page whose fields the user has changed, whether by Cancel, the back button or a navigation link (a change of legal entity excepted), SHALL stay on the page when the user declines, and SHALL NOT ask after a successful save or when nothing changed.

#### Scenario: Unsaved changes, user leaves
- **WHEN** the user has typed in a field and chooses Cancel, and then confirms leaving
- **THEN** the browser returns to the list and the typed input is discarded

#### Scenario: Unsaved changes, user stays
- **WHEN** the user has typed in a field, follows another navigation link and declines the confirmation
- **THEN** the page stays with the input intact

#### Scenario: Back button
- **WHEN** the user has changed a field and uses the browser's back button
- **THEN** the same confirmation is asked before the page is left

#### Scenario: Nothing changed
- **WHEN** the user opens a form and leaves without changing a field
- **THEN** no confirmation is asked

#### Scenario: After saving
- **WHEN** the user saves successfully
- **THEN** the return to the list asks no confirmation

#### Scenario: Prefilled values are not changes
- **WHEN** the create income page has prefilled the invoice number, the category or a legal mention and the user has typed nothing
- **THEN** leaving asks no confirmation

#### Scenario: A picked contact is a change
- **WHEN** the user has picked a contact on a create page and typed nothing else
- **THEN** leaving asks for confirmation

### Requirement: A form page does not outlive its entity
The system SHALL return to the list of the same ledger when the selected legal entity changes while a form page is open, so that an entry of the previous entity is never shown or saved under the new one.

#### Scenario: Switching entity on an edit page
- **WHEN** the user switches legal entity while editing an expense
- **THEN** the gastos list of the newly selected entity is shown

#### Scenario: Switching entity on a create page
- **WHEN** the user switches legal entity on the create income page
- **THEN** the ingresos list of the newly selected entity is shown, with no data typed for the previous entity

#### Scenario: Switch with unsaved changes
- **WHEN** the user has typed in the form and switches legal entity
- **THEN** the list of the new entity is shown without a confirmation, because the typed input belongs to the previous entity and must not be saved under the new one

### Requirement: The list keeps its filter and sort when a form is opened and closed
The system SHALL keep the text filter and the sort of the ingresos and gastos lists in the URL's query, SHALL restore them when the list is opened with them, and SHALL show the list as the user left it after returning from a form with the browser's back button or after Cancel or a save.

#### Scenario: Filter survives a round trip
- **WHEN** the user filters the gastos by "telef", edits a row and saves
- **THEN** the list shows with the filter "telef" applied

#### Scenario: Sort survives a round trip
- **WHEN** the user sorts the ingresos by base amount ascending, opens one and cancels
- **THEN** the list is still sorted by base amount ascending

#### Scenario: Shared link
- **WHEN** the user opens the gastos list with a filter and a sort in the address
- **THEN** the filter box and the sort header show them and the rows follow

#### Scenario: Default
- **WHEN** the list is opened without any query
- **THEN** it shows no filter and the default sort

#### Scenario: Unknown sort
- **WHEN** the query names a column that does not exist
- **THEN** the default sort is used

### Requirement: The ledger stays current in the navigation while on a form page
The system SHALL mark the Ingresos link as the current page on `/ingresos/nuevo` and `/ingresos/:id`, and the Gastos link on `/gastos/nuevo` and `/gastos/:id`.

#### Scenario: Link marked on a form page
- **WHEN** the user is on `/gastos/nuevo`
- **THEN** the Gastos link in the navigation is marked as the current page

### Requirement: Form pages are available in Spanish and English
The system SHALL show the title, buttons and states of the ingreso and gasto form pages, including the not-found and error states, in the language chosen for the browser.

#### Scenario: Spanish titles
- **WHEN** the language is Spanish and the user opens `/ingresos/nuevo` and then the edit page of a gasto
- **THEN** the titles, the Save and Cancel buttons and the confirmation to leave are in Spanish

#### Scenario: English titles
- **WHEN** the language is English
- **THEN** the same texts read in English and no raw translation key appears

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
