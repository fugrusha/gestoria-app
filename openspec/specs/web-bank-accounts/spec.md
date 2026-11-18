# web-bank-accounts Specification

## Purpose

Lets a user keep the selected entity's bank accounts from the browser: see them, add, correct and remove them, so that an ingreso can ask to be paid into one of them.

## Requirements

### Requirement: Bank accounts of the selected entity are listed
The system SHALL show the selected entity's bank accounts in a list with label and IBAN, the IBAN written in groups of four, and SHALL show an empty state when there are none.

#### Scenario: List shown
- **WHEN** a user opens Cuentas bancarias for an entity that has accounts
- **THEN** each account appears with its label and its IBAN in groups of four, as stored by the backend

#### Scenario: Account without a label
- **WHEN** an account has no label
- **THEN** its label cell is empty and its IBAN is shown

#### Scenario: No accounts yet
- **WHEN** the selected entity has no bank accounts
- **THEN** the list shows an empty state with a way to add the first one

#### Scenario: Loading
- **WHEN** the accounts are being fetched
- **THEN** a loading indicator is shown and neither an empty state nor rows are shown

#### Scenario: Load failure
- **WHEN** the accounts cannot be loaded
- **THEN** the screen shows an error with a way to retry and does not present an empty list as if there were no data

### Requirement: The bank accounts list can be filtered and sorted
The system SHALL let the user filter the list by text and sort it by column.

#### Scenario: Filter by text
- **WHEN** the user types part of an account's label or IBAN, with or without spaces
- **THEN** only the accounts containing that text are listed, and a message says so when none match

#### Scenario: Sort by label
- **WHEN** the user sorts by label
- **THEN** the rows are ordered by label

### Requirement: Bank accounts can be created and edited
The system SHALL let the user create an account with an IBAN and an optional label, and edit either, in a dialog, SHALL accept the IBAN typed with spaces or in lower case, and SHALL show the stored result in the list.

#### Scenario: Create with an IBAN only
- **WHEN** the user types an IBAN with spaces and submits
- **THEN** the account is created and appears in the list with that IBAN in groups of four

#### Scenario: Create with a label
- **WHEN** the user also enters the label "Cuenta de impuestos"
- **THEN** the account is stored with that label and appears in the list

#### Scenario: Edit pre-fills current values
- **WHEN** the user opens an existing account for editing
- **THEN** the dialog shows its stored IBAN and label

#### Scenario: Clearing the label
- **WHEN** the user empties the label of an account that has one and saves
- **THEN** the label is empty afterwards

#### Scenario: Missing IBAN
- **WHEN** the user submits without an IBAN
- **THEN** the dialog is not submitted and indicates the IBAN is missing

#### Scenario: Invalid or duplicate IBAN
- **WHEN** the backend responds 422 for a checksum that fails or 409 for an IBAN the entity already has
- **THEN** the dialog stays open with the user's input intact and a message that names the reason

### Requirement: Deleting a bank account asks first and leaves invoices alone
The system SHALL ask the user to confirm deleting a bank account and SHALL state that invoices already issued keep the IBAN they were issued with.

#### Scenario: Delete confirmed
- **WHEN** the user confirms the deletion
- **THEN** the account disappears from the list

#### Scenario: Message
- **WHEN** the confirmation opens
- **THEN** it names the account and says that ingresos keep their payment IBAN

#### Scenario: Delete cancelled
- **WHEN** the user cancels the delete confirmation
- **THEN** the account is unchanged

#### Scenario: Delete fails
- **WHEN** the backend rejects the deletion
- **THEN** the account stays in the list and the failure is shown

### Requirement: Bank accounts stay within the selected entity
The system SHALL only request and modify bank accounts through the selected entity's route and SHALL show a not-found state when the backend responds 404 for an entity or account.

#### Scenario: Entity no longer reachable
- **WHEN** the backend responds 404 for the selected entity's bank accounts
- **THEN** the screen shows a not-found state and does not display another entity's data

#### Scenario: Switching entity
- **WHEN** the user switches legal entity while viewing Cuentas bancarias
- **THEN** the accounts of the newly selected entity are shown and a slow response for the previous entity never replaces them

### Requirement: Cuentas bancarias is reachable from the main navigation
The system SHALL offer a Cuentas bancarias link in the Libros group of the main navigation for signed-in users and SHALL serve the screen at `/cuentas` behind the same session and entity gate as contactos.

#### Scenario: Navigate to bank accounts
- **WHEN** a signed-in user with a selected entity follows the Cuentas bancarias link
- **THEN** the bank accounts screen opens and the link is marked as the current page

#### Scenario: Signed out
- **WHEN** a visitor without a session opens `/cuentas`
- **THEN** they are sent to the sign-in page

### Requirement: The bank accounts screen is available in Spanish and English
The system SHALL show every bank accounts string, including validation and error messages, in the language chosen for the browser, keeping the term IBAN as it is.

#### Scenario: Spanish default
- **WHEN** a user without a language choice opens Cuentas bancarias
- **THEN** the screen, its dialog and the delete confirmation are in Spanish

#### Scenario: English chosen
- **WHEN** the user has chosen English
- **THEN** the same texts, including the navigation link, are in English
