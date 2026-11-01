# Spec Delta

## ADDED Requirements

### Requirement: A client can be picked from the entity's contacts when creating an income
The system SHALL offer, in the create income dialog, a choice among the selected entity's contacts, filterable by typing, and SHALL leave the client fields free for manual entry when none is picked.

#### Scenario: Pick a contact
- **WHEN** the user opens the contact choice while creating an income and types part of a contact's name
- **THEN** the matching contacts of the selected entity are offered and no contact of another entity is

#### Scenario: Picking fills the client fields
- **WHEN** the user picks a contact with name Acme GmbH, country Germany and tax id DE123456789
- **THEN** the client name, client country and client tax id fields show those values and remain editable

#### Scenario: No contact picked
- **WHEN** the user creates an income without picking a contact and types the client by hand
- **THEN** the income is created as before, with no contact link

#### Scenario: No contacts yet
- **WHEN** the selected entity has no contacts
- **THEN** the contact choice says there are none and the client fields work as before

### Requirement: A picked contact's defaults pre-fill the income
The system SHALL fill the IVA rate, operation type, IRPF withholding rate and description fields from the picked contact's defaults, only for the defaults the contact has, and SHALL leave the other fields as they were.

#### Scenario: Defaults filled and visible
- **WHEN** the user picks a contact with default IVA rate 0, operation type non-subject and IRPF withholding rate 0
- **THEN** those three fields show 0, non-subject and 0 before the user submits

#### Scenario: Contact without defaults
- **WHEN** the user picks a contact that has no defaults
- **THEN** the IVA rate, operation type, IRPF withholding rate and description fields keep what they showed and, if empty, the backend's defaults apply on save

#### Scenario: Fields stay editable
- **WHEN** the user changes the pre-filled IVA rate before saving
- **THEN** the income is saved with the changed value, not the contact's default

#### Scenario: Link sent with the income
- **WHEN** the user saves an income after picking a contact
- **THEN** the request carries that contact's id along with the client values shown in the form

#### Scenario: Picking replaces earlier values
- **WHEN** the user picks one contact and then another
- **THEN** the client fields show the second contact's values and the link is to the second contact

### Requirement: The contact choice is for creating, not editing
The system SHALL NOT overwrite the stored values of an existing income by picking a contact, and SHALL keep an existing income's contact link when it is edited.

#### Scenario: Edit does not offer re-filling
- **WHEN** the user opens an existing income for editing
- **THEN** no pick-a-contact choice is offered and the form shows the stored values

#### Scenario: Link preserved on edit
- **WHEN** the user edits and saves an income that is linked to a contact
- **THEN** the income stays linked to that contact
