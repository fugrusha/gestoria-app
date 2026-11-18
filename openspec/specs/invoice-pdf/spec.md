# invoice-pdf Specification

## Purpose

Defines the PDF invoice the system produces for an income: who may fetch it, which stored data it prints, how amounts, dates and non-taxable operations appear, and how missing optional data is handled.

## Requirements

### Requirement: An income can be rendered as a PDF invoice
The system SHALL return a PDF document for an income of an owned entity, and SHALL answer 404 for an income that does not exist, belongs to another entity or whose entity belongs to another user, and 401 without a valid token.

#### Scenario: Owner fetches the PDF
- **WHEN** the owner requests the PDF of one of their entity's incomes
- **THEN** the response is 200 with content type application/pdf and a non-empty document

#### Scenario: Income of another entity
- **WHEN** a user requests the PDF of an income through an entity path it does not belong to, even an entity they also own
- **THEN** the system responds 404

#### Scenario: Another user's entity
- **WHEN** a user requests the PDF of an income under an entity owned by someone else
- **THEN** the system responds 404, the same as for a missing income

#### Scenario: No token
- **WHEN** the PDF is requested without a valid bearer token
- **THEN** the system responds 401

#### Scenario: The document does not change the income
- **WHEN** a PDF is rendered
- **THEN** the income, its entity and every report total are unchanged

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

### Requirement: Amounts are the ledger's amounts, in Spanish format
The system SHALL print the base, IVA amount, IRPF withholding and total exactly as the income reports them, with a comma as decimal separator, a dot for thousands and two decimals, and SHALL print dates as DD.MM.YYYY. The amounts of an income in euros are in euros, and those of an income in a foreign currency are in that currency (see the requirement on foreign-currency invoices).

#### Scenario: Taxable invoice with withholding
- **WHEN** an income with base 1000.00, IVA rate 21 and IRPF rate 15 is rendered
- **THEN** the PDF shows base 1.000,00, VAT 21 % with 210,00, withholding 15 % with -150,00 and total 1.060,00

#### Scenario: Thousands and cents
- **WHEN** an income has base 1234.50
- **THEN** it is printed as 1.234,50

#### Scenario: Date format
- **WHEN** an income is dated 2026-07-31
- **THEN** the date is printed as 31.07.2026

#### Scenario: Currency
- **WHEN** an invoice of an income in euros is rendered
- **THEN** its amounts are in euros and the euro is stated

#### Scenario: No withholding line without withholding
- **WHEN** an income has an IRPF withholding rate of 0
- **THEN** the PDF has no withholding line

### Requirement: Labels are in English
The system SHALL print every fixed label of the invoice in English regardless of the language the app is used in, and SHALL print the user's own text, such as the description and notes, as entered.

#### Scenario: Fixed labels
- **WHEN** an invoice is rendered while the app's language is Spanish
- **THEN** its titles and labels (invoice, number, date, description, total and the like) are in English

#### Scenario: User text unchanged
- **WHEN** the description is a Spanish and English phrase entered by the user
- **THEN** it is printed exactly as entered

### Requirement: Non-taxable operations print "VAT not applicable"
The system SHALL print the words "VAT not applicable", with no VAT rate and no VAT amount, on the invoice of an income whose operation type is exempt, non-subject or reverse charge, whatever IVA rate is stored on it, and SHALL print the notes as the only explanation of why. A taxable income SHALL print its VAT rate and amount, including a rate of 0.

#### Scenario: Non-subject income
- **WHEN** an income with operation type non-subject, stored IVA rate 21 and base 855.00 is rendered
- **THEN** the PDF shows "VAT not applicable", no VAT rate or amount, and a total of 855,00

#### Scenario: Exempt income
- **WHEN** an income with operation type exempt is rendered
- **THEN** the PDF shows "VAT not applicable" and no VAT rate or amount

#### Scenario: Reverse-charge income
- **WHEN** an income with operation type reverse charge is rendered
- **THEN** the PDF shows "VAT not applicable" and no VAT rate or amount

#### Scenario: Taxable at zero rate
- **WHEN** a taxable income with IVA rate 0 is rendered
- **THEN** the PDF shows VAT 0 % with 0,00, because it is a taxable operation at zero rate

### Requirement: Notes are printed under the totals
The system SHALL print an income's notes, keeping their line breaks, in a block under the table and totals.

#### Scenario: Notes with several lines
- **WHEN** an income has notes on three lines
- **THEN** the PDF shows the three lines in order

### Requirement: Text in any script renders
The system SHALL render names, addresses, descriptions and notes containing accented letters and non-Latin scripts without failing and without replacing characters.

#### Scenario: Accents
- **WHEN** a client name contains characters such as á, ñ, ç and ü
- **THEN** the PDF text contains the name exactly

#### Scenario: Non-Latin script
- **WHEN** a client name or address is written in Cyrillic
- **THEN** the PDF is produced and its text contains those characters

### Requirement: A foreign-currency invoice prints its amounts in that currency
The system SHALL print the price, subtotal, VAT, withholding and total of an income in a foreign currency in that currency, taken from the original amount and the rate stored on the income, with the currency code in the column and total labels and the same Spanish number format, and SHALL NOT print them as euros.

#### Scenario: Taxable invoice in USD
- **WHEN** an income in USD with original amount 1000.00, VAT 21 % and withholding 15 % is rendered
- **THEN** the PDF shows price and subtotal 1.000,00, VAT 21 % with 210,00, withholding with -150,00 and TOTAL, USD 1.060,00, with USD named as the currency of the price and total columns

#### Scenario: No euro total
- **WHEN** an income in USD is rendered
- **THEN** the table and totals do not show the euro base amount as the invoice's total

#### Scenario: Euro invoice unchanged
- **WHEN** an income in EUR is rendered
- **THEN** the PDF is as before: euro labels, no exchange-rate line

### Requirement: A taxable foreign-currency invoice states the IVA cuota in euros and the rate
The system SHALL print on the invoice of a taxable income in a foreign currency the IVA cuota in euros, as stored on the income, and the exchange rate used with its date and source, and SHALL print no euro line and no rate line when the operation is exempt, non-subject or reverse charge.

#### Scenario: Taxable invoice with an ECB rate
- **WHEN** a taxable income in USD, with rate 1.0840 dated 2026-11-14 from the ECB and an IVA amount of 193,73 euros, is rendered
- **THEN** the PDF shows the VAT amount in EUR 193,73 and a line stating 1 EUR = 1,0840 USD, the ECB reference rate and the date 14.11.2026

#### Scenario: Manual rate
- **WHEN** a taxable income in USD whose rate source is manual is rendered
- **THEN** the rate line says the rate was entered manually and does not call it an ECB rate or a Banco de España rate

#### Scenario: Non-subject invoice in USD
- **WHEN** a non-subject income in USD is rendered
- **THEN** the PDF shows "VAT not applicable" and prints no euro cuota and no rate line

#### Scenario: Taxable at zero rate
- **WHEN** a taxable income in USD with IVA rate 0 is rendered
- **THEN** the PDF shows VAT 0 % with 0,00 in USD and the euro cuota 0,00 with the rate line, because it is a taxable operation
