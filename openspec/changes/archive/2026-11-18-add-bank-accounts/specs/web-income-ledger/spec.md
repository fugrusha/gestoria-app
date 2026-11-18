# Spec Delta

## ADDED Requirements

### Requirement: A payment account can be chosen on an income
The system SHALL offer, on the create and edit pages of an ingreso, a choice of the selected entity's bank accounts, each shown with its label and its IBAN in groups of four, and a choice of no payment details, and SHALL send the chosen account's IBAN as the income's payment IBAN.

#### Scenario: Choosing an account
- **WHEN** the user chooses one of two accounts on the create page and saves
- **THEN** the request carries that account's IBAN as the payment IBAN

#### Scenario: No payment details
- **WHEN** the user chooses no payment details, or leaves the field untouched on an entity with several accounts
- **THEN** the income is saved without a payment IBAN

#### Scenario: Entity without accounts
- **WHEN** the selected entity has no bank accounts
- **THEN** the field offers only the choice of no payment details and says where accounts are added

#### Scenario: Exactly one account is preselected on create
- **WHEN** the user opens the create page of an entity that has exactly one bank account
- **THEN** that account is chosen, and leaving the page without typing is not an unsaved change

#### Scenario: No default with several accounts
- **WHEN** the user opens the create page of an entity that has two or more bank accounts
- **THEN** no account is chosen until the user picks one

#### Scenario: Edit shows the stored choice
- **WHEN** the user opens an income whose payment IBAN equals an account's IBAN
- **THEN** that account is the chosen one

#### Scenario: A stored IBAN that matches no account
- **WHEN** the user opens an income whose payment IBAN belongs to no account of the entity, because the account was deleted or changed
- **THEN** that IBAN appears as its own option, is the chosen one, and is kept when the income is saved without touching the field

#### Scenario: Accounts that load late
- **WHEN** the accounts arrive after the page has opened
- **THEN** the stored choice is still shown and the user's own pick is not replaced

#### Scenario: Accounts cannot be loaded
- **WHEN** the request for the accounts fails
- **THEN** the page still opens, the field shows only the stored IBAN, if any, and the form can be saved

### Requirement: The payment account choice is available in Spanish and English
The system SHALL show the label, the no-payment-details choice and the hint of the payment account field in the language chosen for the browser, keeping the term IBAN as it is.

#### Scenario: Spanish copy
- **WHEN** the language is Spanish and the create page of an ingreso is open
- **THEN** the payment account field and its choices read in Spanish

#### Scenario: English copy
- **WHEN** the language is English
- **THEN** the same texts read in English

## MODIFIED Requirements

### Requirement: A copied ingreso starts with the source's values, a new number and today's date
The system SHALL prefill a copied ingreso with the source's client name, tax id, country and address, description, base amount, IVA rate, IRPF withholding rate, operation type, category, notes and payment IBAN, with the issue date set to today's local date, and SHALL NOT copy the invoice number or the issued stamp.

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

#### Scenario: Payment IBAN kept
- **WHEN** the user copies an ingreso whose payment IBAN is that of one of the entity's accounts, or of none
- **THEN** the copy shows the same payment IBAN, the matching account or the stored IBAN as its own option, and saving sends it

#### Scenario: Source without payment details
- **WHEN** the user copies an ingreso that has no payment IBAN, for an entity that has exactly one account
- **THEN** the copy has no payment IBAN either, because the source's choice is copied and the single-account preselection applies to new ingresos only
