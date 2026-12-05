# expense-pdf-import Specification

## Purpose

Reads a provider's invoice PDF into an unsaved gasto draft on the server, with a state per field, so the user reviews it and saves it through the ordinary create flow; nothing is stored and nothing leaves the server.

## Requirements

### Requirement: A PDF is read into an unsaved gasto draft under an owned entity
The system SHALL accept one PDF at `/entities/{entity_id}/expenses/...` for the selected entity and SHALL answer with a draft gasto and the state of each of its fields, only when the entity belongs to the authenticated user. Reading a PDF SHALL NOT create or change any gasto, contacto, asset or other record, and SHALL NOT keep the file.

#### Scenario: Draft returned and nothing stored
- **WHEN** an authenticated user uploads a readable invoice PDF under an entity they own
- **THEN** the system answers with a draft and the entity's gastos, contactos and assets are unchanged

#### Scenario: Another user's entity is indistinguishable from a missing one
- **WHEN** an authenticated user uploads a PDF under an entity owned by someone else
- **THEN** the system responds 404, the same as for an entity that does not exist

#### Scenario: Unauthenticated access is rejected
- **WHEN** a request without a valid bearer token uploads a PDF
- **THEN** the system responds 401

### Requirement: Only a readable text PDF within the limits is accepted
The system SHALL reject, with a stable error code and an English message that say why, and with nothing read or stored, a file that is not a PDF, is larger than the size limit, has more pages than the page limit, is encrypted or damaged, or has no extractable text (a scan or a photo).

#### Scenario: Not a PDF
- **WHEN** a user uploads a file whose content is not a PDF, whatever its name or declared type
- **THEN** the system responds 422 saying the file is not a PDF

#### Scenario: Too large
- **WHEN** a user uploads a PDF larger than 5 MiB
- **THEN** the system responds 413 and reads none of it beyond what the check needs

#### Scenario: Too many pages
- **WHEN** a user uploads a PDF of more than 10 pages
- **THEN** the system responds 422 saying the document is too long to import

#### Scenario: Scanned document
- **WHEN** a user uploads a PDF whose pages hold images and no text
- **THEN** the system responds 422 saying the PDF has no readable text and that scans and photos are not supported

#### Scenario: Encrypted or damaged file
- **WHEN** a user uploads an encrypted or corrupt PDF
- **THEN** the system responds 422 and does not answer 500

### Requirement: The document stays on the server
The system SHALL read the PDF with no call to any other service, and SHALL NOT write the document's text or the values read from it to logs.

#### Scenario: No outbound call
- **WHEN** a PDF is read with every outbound network call blocked
- **THEN** the draft is returned as usual

### Requirement: The draft uses the create-gasto fields with a state per field
The system SHALL return the draft's values in the fields the create-gasto request uses, every one optional, and SHALL give each field one state: `found` (read from the document), `suggested` (from a matched contacto or fixed knowledge of the provider), `missing` (nothing to fill) or `warning` (a value with a reason the user must check). Money SHALL be decimal strings.

#### Scenario: Fields covered
- **WHEN** a draft is returned
- **THEN** it can hold the provider name, tax id and country, invoice number, invoice type, description, expense date, currency, base or original amount, IVA rate, operation type, category, deductible percentage and contact id

#### Scenario: Found and missing fields
- **WHEN** an invoice states a provider, a date and amounts but no description
- **THEN** the provider, date and amounts are `found` and the description is `missing`

#### Scenario: Never invented
- **WHEN** the document does not state a field and no contacto or provider knowledge supplies it
- **THEN** the field is `missing` and carries no value

#### Scenario: Category and deductible percentage are not guessed
- **WHEN** the provider matches no contacto
- **THEN** the category and the deductible percentage are `missing`

### Requirement: Warnings are translatable and values are clean
The system SHALL give every warning a stable code, so a client can translate it, and an English message, SHALL give a warning about a document's total that total and its currency as optional fields, so a client can show the amount without parsing the message, and SHALL NOT return a value that contains control characters.

#### Scenario: Warning code
- **WHEN** a draft carries a warning
- **THEN** the warning has a code that does not change with the document and an English message

#### Scenario: Warning carries the total
- **WHEN** a draft carries a warning that the amounts do not add up, that only a total is printed, or that the document is not an invoice, and the document's total was read
- **THEN** the warning has that total as a decimal string and its currency (EUR or USD), and a warning without a known total has neither

#### Scenario: Text with control characters
- **WHEN** the extracted text of a PDF contains NUL or other control characters
- **THEN** no returned value contains them

### Requirement: The entity's own tax id is never the provider's
The system SHALL ignore the selected entity's own tax id, with or without its `ES` prefix, spaces and hyphens, when choosing the provider's tax id, and SHALL answer an issued invoice of the entity with a warning and no gasto values.

#### Scenario: Customer block skipped
- **WHEN** an invoice lists the entity's tax id as the customer and another tax id as the seller
- **THEN** the draft's provider tax id is the seller's

#### Scenario: Only the entity's id present
- **WHEN** a document has no tax id other than the entity's
- **THEN** the provider tax id is `missing`

#### Scenario: Issued invoice
- **WHEN** the document is an invoice the entity itself issued, in the layout of the app's own invoice PDF or of the standard issued-invoice template
- **THEN** the system answers a warning that it is an issued invoice and every field is `missing`

### Requirement: Amounts and dates are read in the formats providers print
The system SHALL read decimal amounts written with a comma or a point as decimal separator and with a point, comma, space or no thousands separator, with an optional currency symbol or code, and SHALL read dates written day-first with a dot, slash or hyphen, with a two- or four-digit year, or with an English month name. A value that cannot be read with certainty SHALL be `missing`, not guessed.

#### Scenario: Spanish and English amounts
- **WHEN** documents print 1.234,56, 1,234.56 and 10 375,80
- **THEN** the amounts read are 1234.56, 1234.56 and 10375.80

#### Scenario: Date formats
- **WHEN** documents print 22/10/2026, 07.04.2026, 17.11.25, November 4, 2026, 03 June 2026 and Sun, 9 Nov 2025
- **THEN** the dates read are 2026-10-22, 2026-04-07, 2025-11-17, 2026-11-04, 2026-06-03 and 2025-11-09

#### Scenario: Unreadable date
- **WHEN** a date is printed as a month and year only
- **THEN** the expense date is `missing`

### Requirement: Printed amounts are checked for consistency, not corrected
The system SHALL keep the base, IVA and total as printed and SHALL mark the amounts `warning` when the base plus the IVA differs from the total by more than 0.02 in the document's currency, and SHALL accept a difference of 0.02 or less as rounding.

#### Scenario: One-cent rounding accepted
- **WHEN** an invoice prints base 13.23, IVA 2.77 and total 16.00 at 21%
- **THEN** the base is 13.23 and the amounts carry no warning

#### Scenario: Mismatch flagged
- **WHEN** an invoice prints base 100.00, IVA 21.00 and total 130.00
- **THEN** the amounts are returned as printed with a `warning` saying they do not add up

#### Scenario: Only a total printed
- **WHEN** a document prints a total and no base or IVA split
- **THEN** the draft does not derive a base from the total, the base is `missing` and the total is mentioned in the warning and given in the warning's total and currency

### Requirement: A foreign-currency invoice keeps its own currency
The system SHALL return the currency the document is in when it is one the ledgers support and the pre-tax amount as the original amount, with no exchange rate and no euro base, and SHALL return the currency as `missing` with a warning for a currency the ledgers do not support.

#### Scenario: USD invoice
- **WHEN** an invoice states $20.00 USD with 0% tax
- **THEN** the draft has currency USD and original amount 20.00 and no exchange rate, rate date, rate source or euro base

#### Scenario: Unsupported currency
- **WHEN** an invoice is in a currency other than EUR and USD
- **THEN** the currency is `missing` with a warning that the currency is not supported and no amount is returned as euros

### Requirement: Reverse charge is read from the document
The system SHALL set the operation type to reverse charge, `found`, when the document states that reverse charge applies, SHALL read the IVA rate printed on the document, and SHALL otherwise leave the operation type to the matched contacto or `missing`, except for a payment notice or bank advice, whose provider implies one (see the notices requirement).

#### Scenario: Reverse charge printed
- **WHEN** an invoice says "Reverse charge applies" and charges 0% tax
- **THEN** the operation type is reverse charge and the IVA rate is 0

#### Scenario: Ordinary taxed invoice
- **WHEN** an invoice charges 21% IVA and says nothing of reverse charge
- **THEN** the IVA rate is 21 and the operation type is not set by the document

### Requirement: Known providers are recognised and the rest read conservatively
The system SHALL recognise the documents of the providers it has a layout for (Anthropic, OpenAI, Apple, Digi, ExpresHub, UCBI, the marketplace-seller invoice layout, Sanitas and TGSS) and read each with that provider's layout, SHALL name the recognised provider in the response, and for any other document SHALL read only the fields whose labels are unambiguous and leave the others `missing`.

#### Scenario: Recognised provider
- **WHEN** a PDF is an Anthropic invoice
- **THEN** the draft names the provider recognised, its provider name, invoice number, date, currency and amount are `found`, and its country is `suggested` (a layout states an address, not a country field)

#### Scenario: Unknown provider
- **WHEN** a PDF from a provider with no layout is uploaded
- **THEN** the response says no provider was recognised and fills only the fields it could read unambiguously

#### Scenario: Layout changed
- **WHEN** a recognised provider's PDF no longer has the fields its layout expects
- **THEN** those fields are `missing`, no value is taken from a neighbouring field, and the response does not answer 500

### Requirement: Payment notices and bank advices are read with a warning
The system SHALL read a payment notice (an insurer's receipt) or a bank advice of a direct debit (a Seguridad Social cuota) as a draft of provider, date and total only, with the IVA rate suggested as 0, the operation type suggested by its provider (a Seguridad Social cuota not subject, an insurer's premium exempt), no invoice number, and a `warning` that the document is not an invoice, and SHALL NOT take a bank's name or tax id as the provider.

#### Scenario: Bank advice of a cuota
- **WHEN** a bank's direct-debit advice for a TGSS cuota de autónomos is uploaded
- **THEN** the provider is TGSS, the date and amount are those of the debit, the IVA rate is suggested 0, the operation type is suggested not subject, and the warning says it is a bank advice and not an invoice

#### Scenario: Payment notice printed twice
- **WHEN** an insurer's notice prints the same amount on the customer's and the bank's copy
- **THEN** the draft holds that amount once and suggests the operation type exempt

#### Scenario: Contacto default wins over the suggested operation type
- **WHEN** a notice's provider matches a contacto whose default operation type is taxable
- **THEN** the draft's operation type is taxable, `suggested` from the contacto

### Requirement: A matching contacto of the entity supplies its defaults
The system SHALL match the provider to one of the selected entity's contactos by tax id, ignoring case, spaces, hyphens and the country prefix, or, for a provider with no tax id on its document, by the name the recognised layout fixes, SHALL link only a single match, and SHALL fill from it the category, deductible percentage, IVA rate, operation type and description it has defaults for as `suggested`, without replacing a value `found` in the document.

#### Scenario: Contacto matched by tax id
- **WHEN** the provider's tax id equals that of one of the entity's contactos that has a default category and deductible percentage
- **THEN** the draft carries that contacto's id, category and deductible percentage as `suggested`

#### Scenario: Document wins over default
- **WHEN** the document states an IVA rate of 0 and the matched contacto's default is 21
- **THEN** the draft's IVA rate is 0 and `found`

#### Scenario: Two contactos match
- **WHEN** two contactos of the entity have the provider's tax id
- **THEN** no contacto is linked and no default is applied

#### Scenario: Another entity's contacto
- **WHEN** the provider's tax id equals that of a contacto of a different entity, even one the user also owns
- **THEN** it is not matched and its defaults are not used
