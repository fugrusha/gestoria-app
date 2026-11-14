# web-contact-ledger Specification

## Purpose

Lets a user keep the selected entity's contacts from the browser: see them, and add, correct and remove them, including the identity and default values that later fill in ingresos and gastos.

## Requirements

### Requirement: Contacts of the selected entity are listed
The system SHALL show the selected entity's contacts in a list with name, tax id, country and the number of linked ingresos and gastos, and SHALL show an empty state when there are none.

#### Scenario: List shown
- **WHEN** a user opens contactos for an entity that has contacts
- **THEN** each contact appears with its name, tax id, country and linked ingreso and gasto counts as returned by the backend

#### Scenario: No contacts yet
- **WHEN** the selected entity has no contacts
- **THEN** the list shows an empty state with a way to add the first one

#### Scenario: Loading
- **WHEN** the contacts are being fetched
- **THEN** a loading indicator is shown and neither an empty state nor rows are shown

#### Scenario: Load failure
- **WHEN** the contacts cannot be loaded
- **THEN** the screen shows an error with a way to retry and does not present an empty list as if there were no data

### Requirement: The contacts list can be filtered and sorted
The system SHALL let the user filter the list by text and sort it by column.

#### Scenario: Filter by text
- **WHEN** the user types part of a contact's name or tax id
- **THEN** only the contacts containing that text are listed, and a message says so when none match

#### Scenario: Sort by name
- **WHEN** the user sorts by name
- **THEN** the rows are ordered by name

### Requirement: Contacts can be created
The system SHALL let the user create a contact with a name, optional tax id and country, and optional defaults for IVA rate, operation type, IRPF withholding rate, description, expense category, income category and deductible percentage, and SHALL show the stored result in the list.

#### Scenario: Create with name only
- **WHEN** the user fills only the name and submits
- **THEN** the contact is created with no tax id, country or defaults and appears in the list

#### Scenario: Create with defaults
- **WHEN** the user also sets country Germany, tax id DE123456789, IVA rate 0, operation type non-subject and IRPF withholding rate 0
- **THEN** the contact is stored with those values and appears in the list

#### Scenario: Create with account defaults
- **WHEN** the user also sets the default category 623 and the default income category 705
- **THEN** the contact is stored with both values

#### Scenario: Missing name
- **WHEN** the user submits without a name
- **THEN** the form is not submitted and indicates the name is missing

#### Scenario: Backend rejects the data
- **WHEN** the backend responds 422 to a create or update, such as for a tax id whose prefix does not match the country
- **THEN** the form stays open with the user's input intact and the rejection is shown

### Requirement: Contact defaults use the backend's fixed choices
The system SHALL offer exactly the operation types, expense categories and income categories the backend accepts and the countries of the fixed country list, SHALL show each account choice as code and name grouped under its non-selectable heading, SHALL NOT allow free-text values for them, and SHALL let each default be left empty.

#### Scenario: Choices
- **WHEN** the user opens the default category, default income category, default operation type or country input
- **THEN** each lists only the accepted values, with an empty choice meaning no default

#### Scenario: Account choices are separate
- **WHEN** the user opens the default category input and then the default income category input
- **THEN** the first lists the 32 gasto accounts and the second the 9 ingreso accounts, each grouped under its headings

#### Scenario: Prefix hint
- **WHEN** the user has chosen an EU country other than Spain
- **THEN** the tax id field tells them its VAT prefix, such as "Starts with DE" and, for Greece, "Starts with EL"

#### Scenario: Edit shows both account defaults
- **WHEN** the user opens a contact with default category 628 and default income category 740 for editing
- **THEN** the form shows 628 and 740

### Requirement: Contacts can be edited
The system SHALL let the user edit any field of an existing contact and SHALL show the stored values when the dialog opens.

#### Scenario: Edit pre-fills current values
- **WHEN** the user opens an existing contact for editing
- **THEN** the form shows its stored name, tax id, country and defaults

#### Scenario: Edit saved
- **WHEN** the user changes a contact's name and saves
- **THEN** the list shows the new name

#### Scenario: Clearing an optional field
- **WHEN** the user empties a contact's tax id or a default and saves
- **THEN** the stored value is cleared

#### Scenario: Editing does not rewrite entries
- **WHEN** the user changes the name of a contact linked to ingresos
- **THEN** those ingresos still show the client name they were recorded with

### Requirement: Deleting a contact warns when it is linked
The system SHALL ask the user to confirm deleting a contact and, when the contact is linked to ingresos or gastos, SHALL state how many of each and that they keep their values but lose the link.

#### Scenario: Delete of a linked contact warns
- **WHEN** the user deletes a contact linked to 3 ingresos and 2 gastos
- **THEN** the confirmation says it is linked to 3 ingresos and 2 gastos and that they keep their values but lose the link to the contact

#### Scenario: Delete of an unlinked contact
- **WHEN** the user deletes a contact with no linked ingresos or gastos
- **THEN** the confirmation asks only to confirm the deletion and mentions no links

#### Scenario: Delete confirmed
- **WHEN** the user confirms the deletion
- **THEN** the contact disappears from the list

#### Scenario: Delete cancelled
- **WHEN** the user cancels the delete confirmation
- **THEN** the contact is unchanged

#### Scenario: Delete fails
- **WHEN** the backend rejects the deletion
- **THEN** the contact stays in the list and the failure is shown

### Requirement: Contacts stay within the selected entity
The system SHALL only request and modify contacts through the selected entity's route and SHALL show a not-found state when the backend responds 404 for an entity or contact.

#### Scenario: Entity no longer reachable
- **WHEN** the backend responds 404 for the selected entity's contacts
- **THEN** the screen shows a not-found state and does not display another entity's data

#### Scenario: Switching entity
- **WHEN** the user switches legal entity while viewing contactos
- **THEN** the contacts of the newly selected entity are shown and a slow response for the previous entity never replaces them

### Requirement: Contactos is reachable from the main navigation
The system SHALL offer a Contactos link in the main navigation for signed-in users and SHALL serve the screen at `/contactos` behind the same session and entity gate as ingresos and gastos.

#### Scenario: Navigate to contacts
- **WHEN** a signed-in user with a selected entity follows the Contactos link
- **THEN** the contacts screen opens and the link is marked as the current page

#### Scenario: Signed out
- **WHEN** a visitor without a session opens `/contactos`
- **THEN** they are sent to the sign-in page

### Requirement: The contacts screen is available in Spanish and English
The system SHALL show every contacts string, including validation and error messages, in the language chosen for the browser, keeping fiscal terms in Spanish.

#### Scenario: Spanish default
- **WHEN** a user without a language choice opens contactos
- **THEN** the screen is in Spanish

#### Scenario: English chosen
- **WHEN** the user has chosen English
- **THEN** the screen, its dialog and the delete warning are in English

### Requirement: A contact's address can be entered
The system SHALL let the user enter an optional address, over several lines, when creating or editing a contact, SHALL show the stored address when the dialog opens, and SHALL clear it when the field is emptied and saved.

#### Scenario: Create with an address
- **WHEN** the user fills the name and a two-line address and submits
- **THEN** the contact is created with that address, line breaks kept

#### Scenario: Edit pre-fills the address
- **WHEN** the user opens a contact that has an address for editing
- **THEN** the address field shows it

#### Scenario: Clearing the address
- **WHEN** the user empties the address of a contact and saves
- **THEN** the stored address is cleared

#### Scenario: Address left empty
- **WHEN** the user leaves the address empty on a new contact
- **THEN** no address is sent

#### Scenario: Spanish and English
- **WHEN** the language is Spanish or English
- **THEN** the address label is shown in that language
