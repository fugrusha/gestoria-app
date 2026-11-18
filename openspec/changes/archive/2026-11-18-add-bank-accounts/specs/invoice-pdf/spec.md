# Spec Delta

## MODIFIED Requirements

### Requirement: The invoice prints the income and the parties
The system SHALL print on the invoice its number, issue date, the issuer (name, NIF, VAT number and the entity's address, email and phone), the client (name, tax id, country and address as stored on the income), the description, quantity 1 with the base amount as price and total, and the payment details stored on the income.

#### Scenario: Complete invoice
- **WHEN** an income numbered 260001 dated 2026-07-31 with base 855.00 and a payment IBAN is rendered for an entity with a name, NIF, address, email and phone
- **THEN** the PDF text contains the number, the date, the entity's details, the client's name, tax id and address, the description, quantity 1, 855,00 as price and total, and the IBAN

#### Scenario: VAT number derived from the NIF
- **WHEN** an entity has NIF Z1234567X
- **THEN** the issuer block shows the NIF Z1234567X and the VAT number ESZ1234567X

#### Scenario: Payment by bank transfer
- **WHEN** the income has a payment IBAN
- **THEN** the invoice states payment by bank transfer and prints that IBAN in groups of four characters

#### Scenario: Payment details come from the income
- **WHEN** the entity's bank accounts are later edited, deleted or added to
- **THEN** downloading the invoice again prints the payment IBAN stored on the income

#### Scenario: Client values come from the income
- **WHEN** the contact an income was copied from is later renamed or given another address
- **THEN** the invoice still prints the client name, tax id and address stored on the income

#### Scenario: Issuer values are current
- **WHEN** the entity's address is changed after an invoice was first downloaded
- **THEN** downloading it again prints the new address

#### Scenario: Description is not cut
- **WHEN** an income's description is 500 characters long
- **THEN** the whole description is printed, wrapped over several lines

### Requirement: Missing optional data is left out
The system SHALL render an invoice when the entity's address, email or phone, the income's payment IBAN, the client's tax id, country or address, the description or the notes are empty, printing nothing for them instead of blanks or placeholders.

#### Scenario: Entity with only name and NIF
- **WHEN** an income with no payment IBAN, of an entity that has no address, email or phone, is rendered
- **THEN** the PDF is produced with the issuer's name, NIF and VAT number only and without a payment section

#### Scenario: Income without a payment IBAN
- **WHEN** an income with no payment IBAN is rendered for an entity that has bank accounts
- **THEN** the PDF has no payment section

#### Scenario: Client without tax id or address
- **WHEN** an income without client tax id, country or address is rendered
- **THEN** the PDF is produced with the client's name only

#### Scenario: No notes
- **WHEN** an income has no notes
- **THEN** the PDF has no notes block
