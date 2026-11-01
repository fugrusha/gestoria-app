# web-expense-ledger Specification

## Purpose

Lets a user keep the selected entity's Libro de Gastos from the browser: see its gastos, and add, correct and remove them, with exact money amounts and the same fixed category and IVA-treatment choices the backend accepts.

## Requirements

### Requirement: Gastos of the selected entity are listed
The system SHALL show the selected entity's gastos in a list with date, provider, category, base amount, IVA amount and total, and SHALL show an empty state when there are none.

#### Scenario: List shown
- **WHEN** a user opens gastos for an entity that has expenses
- **THEN** each expense appears with its date, provider, category, base, IVA amount and total as returned by the backend

#### Scenario: No gastos yet
- **WHEN** the selected entity has no expenses
- **THEN** the list shows an empty state with a way to add the first one

#### Scenario: Load failure
- **WHEN** the gastos cannot be loaded
- **THEN** the screen shows an error and does not present an empty list as if there were no data

### Requirement: Gastos can be created
The system SHALL let the user create a gasto with category, provider name, optional provider tax id and description, date, base amount, IVA rate, deductible percentage and operation type, and SHALL show the stored result in the list.

#### Scenario: Create with required fields
- **WHEN** the user fills category, provider, date and base amount and submits
- **THEN** the gasto is created with the backend's defaults for IVA rate, deductible percentage and operation type, and appears in the list with computed amounts

#### Scenario: Create with all fields
- **WHEN** the user also sets IVA rate 10, deductible percentage 50 and operation type taxable
- **THEN** the created gasto is stored with those values and the list shows the backend's computed amounts

#### Scenario: Missing required input
- **WHEN** the user submits without a category, provider, date or base amount
- **THEN** the form is not submitted and indicates which fields are missing

#### Scenario: Backend rejects the data
- **WHEN** the backend responds 422 to a create or update
- **THEN** the form stays open with the user's input intact and the rejection is shown

### Requirement: Category and operation type use the backend's fixed choices
The system SHALL offer exactly the expense categories and operation types the backend accepts, and SHALL NOT allow free-text values for either.

#### Scenario: Category choices
- **WHEN** the user opens the category input
- **THEN** it lists the backend's expense categories and nothing else

#### Scenario: Backend gains a category
- **WHEN** the backend's expense categories change and the generated API types are regenerated
- **THEN** the category input reflects the new set without a separate hand-maintained list

### Requirement: Gastos can be edited and deleted
The system SHALL let the user edit any field of an existing gasto and delete a gasto after confirming, and SHALL reflect the backend's recomputed amounts afterwards.

#### Scenario: Edit
- **WHEN** the user changes a gasto's base amount and saves
- **THEN** the list shows the new base and the backend's recomputed IVA and total

#### Scenario: Edit pre-fills current values
- **WHEN** the user opens an existing gasto for editing
- **THEN** the form shows its current stored values

#### Scenario: Delete confirmed
- **WHEN** the user confirms deletion of a gasto
- **THEN** it disappears from the list

#### Scenario: Delete cancelled
- **WHEN** the user cancels the delete confirmation
- **THEN** the gasto is unchanged

### Requirement: Money is never handled as a floating-point number
The system SHALL send and receive money amounts and percentages as decimal strings and SHALL display backend-computed amounts exactly as returned, to the cent.

#### Scenario: Request payload
- **WHEN** a gasto with base amount 1234.50 is saved
- **THEN** the request body carries the amount as the string "1234.50", not a JSON number

#### Scenario: No floating-point drift
- **WHEN** a gasto with base 0.10 and a gasto with base 0.20 are listed
- **THEN** any displayed figure derived from them is the backend's value, not a client-side sum such as 0.30000000000000004

#### Scenario: Locale input
- **WHEN** the user types an amount with a comma as decimal separator
- **THEN** the amount is accepted and sent in the backend's dot-decimal string format with its digits unchanged

#### Scenario: Unparseable amount
- **WHEN** the user types text that is not a valid amount
- **THEN** the form is not submitted and the field shows an error

### Requirement: Gastos stay within the selected entity
The system SHALL only request and modify gastos through the selected entity's route and SHALL show a not-found state when the backend responds 404 for an entity or gasto.

#### Scenario: Entity no longer reachable
- **WHEN** the backend responds 404 for the selected entity's gastos
- **THEN** the screen shows a not-found state and does not display another entity's data

### Requirement: A provider can be picked from the entity's contacts when creating a gasto
The system SHALL offer, in the create gasto dialog, a choice among the selected entity's contacts, filterable by typing, and SHALL leave the provider fields free for manual entry when none is picked.

#### Scenario: Pick a contact
- **WHEN** the user opens the contact choice while creating a gasto and types part of a contact's name
- **THEN** the matching contacts of the selected entity are offered and no contact of another entity is

#### Scenario: Picking fills the provider fields
- **WHEN** the user picks a contact with name Telefónica and tax id A82018474
- **THEN** the provider name and provider tax id fields show those values and remain editable

#### Scenario: No contact picked
- **WHEN** the user creates a gasto without picking a contact and types the provider by hand
- **THEN** the gasto is created as before, with no contact link

#### Scenario: No contacts yet
- **WHEN** the selected entity has no contacts
- **THEN** the contact choice says there are none and the provider fields work as before

### Requirement: A picked contact's defaults pre-fill the gasto
The system SHALL fill the category, IVA rate, deductible percentage, operation type and description fields from the picked contact's defaults, only for the defaults the contact has, and SHALL leave the other fields as they were.

#### Scenario: Defaults filled and visible
- **WHEN** the user picks a contact with a default category, IVA rate 21 and deductible percentage 50
- **THEN** those fields show the category, 21 and 50 before the user submits

#### Scenario: Contact without defaults
- **WHEN** the user picks a contact that has no defaults
- **THEN** the category, IVA rate, deductible percentage, operation type and description fields keep what they showed and, if empty, the backend's defaults apply on save

#### Scenario: Fields stay editable
- **WHEN** the user changes the pre-filled category before saving
- **THEN** the gasto is saved with the changed value, not the contact's default

#### Scenario: Link sent with the gasto
- **WHEN** the user saves a gasto after picking a contact
- **THEN** the request carries that contact's id along with the provider values shown in the form

#### Scenario: Picking replaces earlier values
- **WHEN** the user picks one contact and then another
- **THEN** the provider fields show the second contact's values and the link is to the second contact

### Requirement: The contact choice is for creating, not editing
The system SHALL NOT overwrite the stored values of an existing gasto by picking a contact, and SHALL keep an existing gasto's contact link when it is edited.

#### Scenario: Edit does not offer re-filling
- **WHEN** the user opens an existing gasto for editing
- **THEN** no pick-a-contact choice is offered and the form shows the stored values

#### Scenario: Link preserved on edit
- **WHEN** the user edits and saves a gasto that is linked to a contact
- **THEN** the gasto stays linked to that contact
