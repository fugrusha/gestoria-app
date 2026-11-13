# Spec Delta

## ADDED Requirements

### Requirement: A contact can carry an address
The system SHALL let a contact carry an optional address, free text that may span several lines, SHALL return it on read, and SHALL NOT use it as an entry default or change entries linked to the contact when it changes.

#### Scenario: Address stored
- **WHEN** a contact is created with a two-line address
- **THEN** it is returned with its line breaks, after trimming surrounding whitespace

#### Scenario: Created without an address
- **WHEN** a contact is created without an address
- **THEN** the address is returned as empty

#### Scenario: Address cleared
- **WHEN** a contact is patched with a null address
- **THEN** the address is empty afterwards and the other fields are unchanged

#### Scenario: Changing the address leaves incomes alone
- **WHEN** the address of a contact linked to incomes is changed
- **THEN** each income keeps the client address it was saved with
