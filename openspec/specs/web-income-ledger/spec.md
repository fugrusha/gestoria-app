# web-income-ledger Specification

## Purpose

Lets a user keep the selected entity's Libro de Ingresos from the browser: see its incomes, and add, correct and remove them, with exact money amounts and the same fixed IVA-treatment choices the backend accepts.

## Requirements

### Requirement: Incomes of the selected entity are listed
The system SHALL show the selected entity's incomes in a list with issue date, invoice number, client, base amount, IVA amount, IRPF withholding amount and total, and SHALL show an empty state when there are none.

#### Scenario: List shown
- **WHEN** a user opens ingresos for an entity that has incomes
- **THEN** each income appears with its issue date, invoice number, client, base, IVA amount, withholding amount and total as returned by the backend

#### Scenario: No incomes yet
- **WHEN** the selected entity has no incomes
- **THEN** the list shows an empty state with a way to add the first one

#### Scenario: Loading
- **WHEN** the incomes are being fetched
- **THEN** a loading indicator is shown and neither an empty state nor amounts are shown

#### Scenario: Load failure
- **WHEN** the incomes cannot be loaded
- **THEN** the screen shows an error with a way to retry and does not present an empty list as if there were no data

### Requirement: The incomes list can be filtered and sorted
The system SHALL let the user filter the list by text and sort it by column, without changing any displayed amount.

#### Scenario: Filter by text
- **WHEN** the user types part of a client name, invoice number, tax id or description
- **THEN** only the incomes containing that text are listed, and a message says so when none match

#### Scenario: Sort by amount
- **WHEN** the user sorts by base amount
- **THEN** the rows are ordered numerically by that amount and each amount is still shown exactly as the backend returned it

### Requirement: Incomes can be created
The system SHALL let the user create an income with invoice number, issue date, client name, optional client tax id and description, base amount, IVA rate, IRPF withholding rate and operation type, and SHALL show the stored result in the list.

#### Scenario: Create with required fields
- **WHEN** the user fills invoice number, issue date, client and base amount and submits
- **THEN** the income is created with the backend's defaults for IVA rate, withholding rate and operation type, and appears in the list with computed amounts

#### Scenario: Create with all fields
- **WHEN** the user also sets IVA rate 10, withholding rate 7 and operation type exempt
- **THEN** the created income is stored with those values and the list shows the backend's computed amounts

#### Scenario: Missing required input
- **WHEN** the user submits without an invoice number, issue date, client or base amount
- **THEN** the form is not submitted and indicates which fields are missing

#### Scenario: Backend rejects the data
- **WHEN** the backend responds 422 to a create or update
- **THEN** the form stays open with the user's input intact and the rejection is shown

### Requirement: Operation type uses the backend's fixed choices
The system SHALL offer exactly the operation types the backend accepts for incomes and SHALL NOT allow a free-text value.

#### Scenario: Operation type choices
- **WHEN** the user opens the operation type input
- **THEN** it lists the backend's operation types and nothing else, with "Default (taxable)" additionally offered when creating

#### Scenario: Backend gains an operation type
- **WHEN** the backend's operation types change and the generated API types are regenerated
- **THEN** the input reflects the new set without a separate hand-maintained list

### Requirement: Incomes can be edited and deleted
The system SHALL let the user edit any field of an existing income and delete an income after confirming, and SHALL reflect the backend's recomputed amounts afterwards.

#### Scenario: Edit
- **WHEN** the user changes an income's base amount and saves
- **THEN** the list shows the new base and the backend's recomputed IVA, withholding and total

#### Scenario: Edit pre-fills current values
- **WHEN** the user opens an existing income for editing
- **THEN** the form shows its current stored values, including IVA rate and withholding rate

#### Scenario: Clearing an optional field
- **WHEN** the user empties an income's client tax id or description and saves
- **THEN** the stored value is cleared

#### Scenario: Delete confirmed
- **WHEN** the user confirms deletion of an income
- **THEN** it disappears from the list

#### Scenario: Delete cancelled
- **WHEN** the user cancels the delete confirmation
- **THEN** the income is unchanged

#### Scenario: Delete fails
- **WHEN** the backend rejects the deletion
- **THEN** the income stays in the list and the failure is shown

### Requirement: Money is never handled as a floating-point number
The system SHALL send and receive income amounts and percentages as decimal strings and SHALL display backend-computed amounts exactly as returned, to the cent.

#### Scenario: Request payload
- **WHEN** an income with base amount 1234.50 and withholding rate 15 is saved
- **THEN** the request body carries both as strings ("1234.50" and "15"), not JSON numbers

#### Scenario: No client-side arithmetic
- **WHEN** incomes are listed
- **THEN** every displayed IVA, withholding and total figure is the backend's value, never a figure computed in the browser

#### Scenario: Locale input
- **WHEN** the user types an amount with a comma as decimal separator
- **THEN** the amount is accepted and sent in the backend's dot-decimal string format with its digits unchanged

#### Scenario: Unparseable amount
- **WHEN** the user types text that is not a valid amount or a percentage outside 0 to 100
- **THEN** the form is not submitted and the field shows an error

### Requirement: Incomes stay within the selected entity
The system SHALL only request and modify incomes through the selected entity's route and SHALL show a not-found state when the backend responds 404 for an entity or income.

#### Scenario: Entity no longer reachable
- **WHEN** the backend responds 404 for the selected entity's incomes
- **THEN** the screen shows a not-found state and does not display another entity's data

#### Scenario: Switching entity
- **WHEN** the user switches legal entity while viewing ingresos
- **THEN** the incomes of the newly selected entity are shown and a slow response for the previous entity never replaces them

### Requirement: Ingresos is reachable from the main navigation
The system SHALL offer an Ingresos link in the main navigation for signed-in users and SHALL serve the screen at `/ingresos` behind the same session and entity gate as gastos.

#### Scenario: Navigate to incomes
- **WHEN** a signed-in user with a selected entity follows the Ingresos link
- **THEN** the incomes screen opens and the link is marked as the current page

#### Scenario: Signed out
- **WHEN** a visitor without a session opens `/ingresos`
- **THEN** they are sent to the sign-in page

### Requirement: The client country can be set on an income
The system SHALL let the user choose an optional client country when creating or editing an income, from a fixed list of countries, SHALL pre-fill it when editing, and SHALL explain that an EU client's VAT number must start with its country's prefix.

#### Scenario: Create with a country
- **WHEN** the user fills the required fields, chooses Germany and enters tax id DE123456789
- **THEN** the income is created with client country DE and appears in the list

#### Scenario: Country left empty
- **WHEN** the user leaves the client country empty
- **THEN** no country is sent and the income is created without one

#### Scenario: Edit pre-fills the country
- **WHEN** the user opens an income with client country FR for editing
- **THEN** the country input shows France

#### Scenario: Clearing the country
- **WHEN** the user clears the country of an income and saves
- **THEN** the stored client country is cleared

#### Scenario: Prefix hint
- **WHEN** the user has chosen an EU country other than Spain
- **THEN** the tax id field tells them its VAT prefix, such as "Starts with DE" and, for Greece, "Starts with EL"

#### Scenario: Backend rejects a mismatching prefix
- **WHEN** the backend responds 422 because the tax id prefix does not match the country
- **THEN** the form stays open with the user's input intact and the rejection is shown

#### Scenario: Country list
- **WHEN** the user opens the country input
- **THEN** it lists the EU member states first and other countries after them, each by name in the current language, and offers no free-text value
