# Spec Delta

## ADDED Requirements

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
