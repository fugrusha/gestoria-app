# Spec Delta

## ADDED Requirements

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
