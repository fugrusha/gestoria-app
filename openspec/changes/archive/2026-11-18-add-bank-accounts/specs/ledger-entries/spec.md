# Spec Delta

## ADDED Requirements

### Requirement: Incomes record an optional payment IBAN
The system SHALL let an income carry a payment IBAN, the account its invoice asks to be paid into, optional and empty by default, SHALL return it on read, and SHALL accept an income without one.

#### Scenario: Created without a payment IBAN
- **WHEN** an income is created without a payment IBAN
- **THEN** it is returned with a null payment IBAN

#### Scenario: Stored normalised
- **WHEN** an income is created with the payment IBAN "es91 2100 0418 4502 0005 1332"
- **THEN** it is stored and returned as "ES9121000418450200051332"

#### Scenario: Cleared on update
- **WHEN** an income is patched with a null payment IBAN, or one of only spaces
- **THEN** the payment IBAN is empty afterwards and the other fields are unchanged

#### Scenario: Too long
- **WHEN** an income is created or updated with a payment IBAN of more than 34 characters once spaces are removed
- **THEN** the system responds 422 and stores nothing

#### Scenario: Reports are unaffected
- **WHEN** an income's payment IBAN is set or changed
- **THEN** no report total, Modelo 349 operator, libro registro row or computed amount changes

### Requirement: The payment IBAN is a copy and is not checked against the entity's accounts
The system SHALL keep an income's payment IBAN as its own value, with no pointer to a bank account, SHALL NOT require it to equal an IBAN of the entity's accounts, SHALL NOT apply the IBAN checksum to it, and SHALL NOT change it when an account is edited or deleted.

#### Scenario: Account renamed or edited
- **WHEN** a bank account's IBAN or label is changed after an income copied its IBAN
- **THEN** the income's payment IBAN is unchanged

#### Scenario: Account deleted
- **WHEN** the bank account an income's payment IBAN was copied from is deleted
- **THEN** the income keeps its payment IBAN

#### Scenario: Value that matches no account
- **WHEN** an income is created or updated with a payment IBAN that no account of the entity has
- **THEN** it is stored as given, after normalising

#### Scenario: A legacy value does not block an edit
- **WHEN** an income whose stored payment IBAN fails the checksum is updated, with the same payment IBAN sent back, to change another field
- **THEN** the update succeeds
