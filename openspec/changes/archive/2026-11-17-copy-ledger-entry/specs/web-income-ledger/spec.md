# Spec Delta

## ADDED Requirements

### Requirement: A copied ingreso starts with the source's values, a new number and today's date
The system SHALL prefill a copied ingreso with the source's client name, tax id, country and address, description, base amount, IVA rate, IRPF withholding rate, operation type, category and notes, with the issue date set to today's local date, and SHALL NOT copy the invoice number or the issued stamp.

#### Scenario: Values copied
- **WHEN** the user copies an ingreso for client Acme with base 1200.00, IVA 21 %, IRPF 15 % and category 705
- **THEN** the form shows those values and the same client details, description and notes

#### Scenario: New number
- **WHEN** the user copies an ingreso numbered 260007
- **THEN** the invoice number is the backend's suggestion for the issue date's year, not 260007, and stays editable

#### Scenario: Today's date
- **WHEN** the user copies an ingreso issued on an earlier date
- **THEN** the issue date is today's date in the user's time zone, and the number suggestion follows that date's year

#### Scenario: Not issued
- **WHEN** the user copies an ingreso that was marked as issued and saves the copy
- **THEN** the new ingreso is not shown as issued

#### Scenario: Notes kept
- **WHEN** the user copies an ingreso whose notes were edited by hand
- **THEN** the notes are copied as they are, and a legal mention suggestion does not replace them until the operation type, country or tax id changes

### Requirement: A copied ingreso keeps the link to the source's contact
The system SHALL link a saved copy to the same contact as its source, when the source had one, without that being a change the user must confirm, and SHALL leave the copy unlinked when the source had none.

#### Scenario: Linked source
- **WHEN** the user copies an ingreso linked to a contact and saves it
- **THEN** the new ingreso is linked to that contact, and its client fields hold the copied values, not the contact's current ones

#### Scenario: Contact since deleted
- **WHEN** the source's contact was deleted, so the source has no link
- **THEN** the copy is saved without a link and no error is shown

#### Scenario: Picking another contact
- **WHEN** the user picks a different contact on the copy page
- **THEN** the contact's values replace the copied client fields as on any create page, and the copy links to the picked contact

### Requirement: A copy is validated as a new ingreso
The system SHALL check a copied ingreso as it checks a new one: a duplicate invoice number is rejected, a missing required field blocks saving, and the IVA rate, IRPF rate and operation type SHALL be sent as the form holds them.

#### Scenario: Duplicate number
- **WHEN** the user types the invoice number of an existing ingreso into a copy and saves
- **THEN** the backend rejects it, the page stays with the input intact and the duplicate-number message is shown

#### Scenario: Required field emptied
- **WHEN** the user empties the client name of a copy and saves
- **THEN** the form is not submitted and the field shows an error
