# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
