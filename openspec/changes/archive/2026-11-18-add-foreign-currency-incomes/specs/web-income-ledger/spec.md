# Spec Delta

## MODIFIED Requirements

### Requirement: A copied ingreso starts with the source's values, a new number and today's date
The system SHALL prefill a copied ingreso with the source's client name, tax id, country and address, description, base amount (or, for a foreign-currency source, its currency and original amount), IVA rate, IRPF withholding rate, operation type, category, notes and payment IBAN, with the issue date set to today's local date, and SHALL NOT copy the invoice number, the issued stamp or the exchange rate and its date.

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

#### Scenario: Foreign-currency source
- **WHEN** the user copies an ingreso in USD with original amount 1000.00 and rate 1.0840
- **THEN** the copy shows currency USD and original amount 1000.00, and asks for the rate of today's date as a new ingreso does, instead of reusing 1.0840

## ADDED Requirements

### Requirement: An ingreso can be entered in a foreign currency
The system SHALL offer on the create and edit pages of an ingreso a currency choice of euro and US dollar, euro being the default, and, for a foreign currency, SHALL replace the base amount field with an original amount in that currency and show the exchange rate, the rate date, the rate source and the euro base derived by the backend, sending the currency, original amount, rate, rate date and source and no base amount.

#### Scenario: Euro is the default
- **WHEN** the user opens the create page
- **THEN** the currency is euro and the form is as before, with a base amount field and none of the foreign-currency fields

#### Scenario: Choosing a foreign currency
- **WHEN** the user chooses US dollar
- **THEN** the base amount field is replaced by an original amount field and the rate, rate date, source and euro base appear

#### Scenario: Saving
- **WHEN** the user fills the original amount 1000,00 with rate 1,0840 on rate date 14/11/2026 and saves
- **THEN** the request carries currency USD, original amount "1000.00", rate "1.0840", the rate date and the source, carries no base amount, and the list shows the backend's euro base and amounts

#### Scenario: Original amount required
- **WHEN** the user saves a USD ingreso without an original amount
- **THEN** the save is refused with a message on that field and nothing is sent

#### Scenario: Back to euro
- **WHEN** the user switches the currency back to euro
- **THEN** the foreign-currency fields are hidden and the form sends a base amount as before

#### Scenario: Edit page of a USD ingreso
- **WHEN** the user opens a stored USD ingreso
- **THEN** its currency, original amount, rate, rate date and source are shown as stored, and no rate is looked up until the user changes the currency or the rate date

### Requirement: The rate is looked up for the rate date and can be overwritten
The system SHALL fill the rate from the backend's lookup when a foreign currency is chosen on a new ingreso and whenever the rate date or the currency changes while the rate has not been typed, SHALL let the rate date follow the issue date until it is edited, SHALL show the observation date and a notice when it differs from the rate date, and SHALL set the source to manual when the user types a rate.

#### Scenario: Rate filled on choosing the currency
- **WHEN** the user chooses US dollar with an issue date of 14/11/2026 and the lookup answers 1.0840 for that day
- **THEN** the rate field shows 1.0840, the rate date is 14/11/2026 and the source reads as the ECB reference rate

#### Scenario: Rate date follows the issue date
- **WHEN** the user changes the issue date and has not edited the rate date
- **THEN** the rate date changes with it and the rate is looked up again

#### Scenario: Rate date edited
- **WHEN** the user edits the rate date and then changes the issue date
- **THEN** the rate date stays as the user set it

#### Scenario: Day without a rate
- **WHEN** the rate date is a Saturday and the lookup answers with Friday's observation
- **THEN** the rate is Friday's, the observation date is shown, and a notice says the rate is from the previous working day

#### Scenario: Typed rate
- **WHEN** the user types a rate of 1,1 over a looked-up one
- **THEN** the rate is sent as "1.1" with source manual, the euro base follows it, and changing the rate date afterwards does not overwrite it

#### Scenario: Digits kept
- **WHEN** the user types a rate with up to eight decimals, with a comma or a dot
- **THEN** it is accepted and sent in dot form with its digits unchanged, and a rate with nine decimals, zero or a negative one is refused on the field

#### Scenario: Lookup in flight
- **WHEN** the rate date changes while an earlier lookup is pending
- **THEN** only the answer for the latest date is used

### Requirement: A failed lookup does not block the form
The system SHALL, when the rate lookup fails, show that the rate could not be fetched and ask the user to type it, and SHALL still let the ingreso be saved with a typed rate and the manual source.

#### Scenario: ECB unavailable
- **WHEN** the lookup answers 502
- **THEN** the form shows a message that the ECB rate could not be fetched, the rate field is empty and editable, and no rate is invented

#### Scenario: No rate in reach
- **WHEN** the lookup answers 404
- **THEN** the form shows a message that no rate was found for the date and asks for one to be typed

#### Scenario: Saving after a failure
- **WHEN** the user types a rate after a failed lookup and saves
- **THEN** the ingreso is created with that rate and source manual

#### Scenario: Retry
- **WHEN** the lookup failed and the user changes the rate date
- **THEN** the lookup is tried again

### Requirement: The euro base is shown from the backend
The system SHALL show the euro base of a foreign-currency ingreso as the backend's conversion of the typed original amount at the shown rate, without computing it in the browser, and SHALL show nothing for it while the amount or rate is missing or invalid.

#### Scenario: Preview
- **WHEN** the user has original amount 1000.00 and rate 1.0840
- **THEN** the form shows the euro base 922.51 as formatted from the backend's answer

#### Scenario: Incomplete input
- **WHEN** the original amount is empty or the rate is invalid
- **THEN** no euro base is shown and no conversion is requested

#### Scenario: Typing quickly
- **WHEN** the user changes the amount several times in a row
- **THEN** the euro base shown is the one for the latest input

### Requirement: The ECB caveat is shown with the rate
The system SHALL show next to the exchange rate that it is the ECB's euro reference rate, published for information purposes only, that it is converted at the devengo date and not the payment date, and that the figures are a draft the user checks.

#### Scenario: Caveat visible
- **WHEN** a foreign currency is chosen
- **THEN** the rate field's hint states the source, the information-only caveat and that the conversion is at the rate date

#### Scenario: Manual source
- **WHEN** the rate was typed
- **THEN** the source reads as manual and the caveat about ECB publication is replaced by a note that the user answers for the rate

### Requirement: Unsaved changes include the foreign-currency fields
The system SHALL count a changed currency, original amount, rate or rate date as an unsaved change, and SHALL NOT count the rate, rate date or source the form filled in itself.

#### Scenario: Typed amount
- **WHEN** the user chooses US dollar, types an original amount and leaves
- **THEN** the form asks "Leave without saving?"

#### Scenario: Filled by the form
- **WHEN** the user opens a copy of a USD ingreso and does not touch it
- **THEN** leaving does not ask

### Requirement: The foreign-currency fields are available in Spanish and English
The system SHALL show the labels, hints, notices and error messages of the currency choice, the original amount, the rate, the rate date, the source and the euro base in the language chosen for the browser, keeping the terms IVA and ECB unchanged.

#### Scenario: Spanish copy
- **WHEN** the language is Spanish and US dollar is chosen
- **THEN** the foreign-currency fields, the caveat and the failure messages read in Spanish, with the rate in comma form

#### Scenario: English copy
- **WHEN** the language is English
- **THEN** the same texts read in English with the rate in dot form
