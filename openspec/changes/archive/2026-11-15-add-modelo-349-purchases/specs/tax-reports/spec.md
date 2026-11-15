## RENAMED Requirements

- FROM: `### Requirement: Modelo 349 lists the EU businesses the entity provided services to`
- TO: `### Requirement: Modelo 349 lists the EU operators the entity provided services to or bought services from`

## MODIFIED Requirements

### Requirement: Modelo 349 lists the EU operators the entity provided services to or bought services from
The system SHALL compute Modelo 349 for one owned entity, year and quarter as one operator per key and EU VAT number, with the operator's country, VAT number, name, key and the sum of the base amounts of its qualifying entries: key S for services the entity provides (incomes), key I for services it buys (gastos). The report SHALL carry one total base and operator count per key, S and I, each 0.00 and 0 when the key has no operators.

#### Scenario: Two incomes from one client
- **WHEN** the quarter has two qualifying incomes for the same German VAT number with bases 1000.00 and 500.00
- **THEN** the report has one key S operator for it with base 1500.00, and the key S total base is 1500.00

#### Scenario: Two clients
- **WHEN** the quarter has qualifying incomes for an Irish and a French client
- **THEN** the report has two key S operators, each with its own country, VAT number and base, and the key S operator count is 2

#### Scenario: Two gastos from one provider
- **WHEN** the quarter has two qualifying gastos for the same Irish VAT number with bases 200.00 and 100.00
- **THEN** the report has one key I operator for it with base 300.00, and the key I total base is 300.00

#### Scenario: Same counterparty on both sides
- **WHEN** the quarter has a qualifying income and a qualifying gasto for the same German VAT number
- **THEN** the report has two operators for it, one with key S and one with key I, each with its own base, and neither total includes the other

#### Scenario: Client name varies between invoices
- **WHEN** incomes, or gastos, for the same key and VAT number carry different names
- **THEN** the operator is named after the most recent of those entries by date

#### Scenario: Nothing to report
- **WHEN** the quarter has no qualifying incomes or gastos
- **THEN** the report succeeds with no operators, both totals 0.00 with 0 operators, and nothing to review

### Requirement: Modelo 349 uses calendar quarters and one entity
The system SHALL attribute an income to the calendar quarter of its issue date and a gasto to the calendar quarter of its expense date, and SHALL consider only entries of the requested entity.

#### Scenario: Quarter boundaries
- **WHEN** a qualifying income is issued on 31 March and another on 1 April
- **THEN** the first appears only in Q1 and the second only in Q2

#### Scenario: Quarter boundaries for gastos
- **WHEN** a qualifying gasto is dated 30 June and another 1 July
- **THEN** the first appears only in Q2 and the second only in Q3

#### Scenario: Other entities excluded
- **WHEN** another entity of the same or a different user has qualifying incomes or gastos in the quarter
- **THEN** none of them appears in the report

#### Scenario: Entity not owned
- **WHEN** a user requests the Modelo 349 of an entity owned by someone else
- **THEN** the system responds 404, the same as for an entity that does not exist

#### Scenario: Invalid quarter
- **WHEN** the requested quarter is outside 1 to 4
- **THEN** the system responds 422

### Requirement: Modelo 349 stays consistent with Modelo 303
The system SHALL ensure that the key S total base of Modelo 349 for a quarter never exceeds the non-subject operations total reported in that quarter's Modelo 303, that the key I total base never exceeds the reverse-charge gastos figure of the same Modelo 303, and SHALL leave every Modelo 303 and Modelo 390 figure unchanged.

#### Scenario: All non-subject incomes are EU services
- **WHEN** every non-subject income in the quarter qualifies for Modelo 349
- **THEN** the key S total base equals the Modelo 303 non-subject operations figure

#### Scenario: Some non-subject incomes are outside the EU
- **WHEN** the quarter also has a non-subject income to a US client
- **THEN** the key S total base is lower than the Modelo 303 non-subject operations figure by that income's base

#### Scenario: All reverse-charge gastos are EU services
- **WHEN** every reverse-charge gasto in the quarter qualifies for Modelo 349
- **THEN** the key I total base equals the Modelo 303 reverse-charge gastos figure

#### Scenario: Some reverse-charge gastos are from outside the EU
- **WHEN** the quarter also has a reverse-charge gasto from a US provider
- **THEN** the key I total base is lower than the Modelo 303 reverse-charge gastos figure by that gasto's base

## ADDED Requirements

### Requirement: Only reverse-charge gastos from EU providers qualify for key I
The system SHALL treat a gasto as qualifying for key I only when its operation type is reverse charge, its provider country is an EU member state other than Spain, and it has a provider VAT number whose prefix matches that country. It SHALL treat every qualifying gasto as a purchase of services.

#### Scenario: Taxable gasto excluded
- **WHEN** a gasto from a German provider is taxable at 21 %
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Exempt gasto excluded
- **WHEN** a gasto from a German provider is exempt
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Spanish provider excluded
- **WHEN** a reverse-charge gasto has provider country ES
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Non-EU provider excluded
- **WHEN** a reverse-charge gasto has a provider country outside the EU, such as US, GB or CH
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Greek VAT prefix
- **WHEN** a reverse-charge gasto has provider country GR and VAT number EL123456789
- **THEN** it qualifies

#### Scenario: Prefix and separators normalised
- **WHEN** one gasto has VAT number "ie 638 8047V" and another "IE6388047V", both with provider country IE
- **THEN** both count towards one key I operator with VAT number IE6388047V

### Requirement: Modelo 349 flags gastos it cannot classify
The system SHALL list for review every reverse-charge gasto in the quarter that has no provider country, or an EU country other than Spain with no VAT number or a VAT number whose prefix does not match the country, with its source (gasto), identity, invoice number if any, date, provider name and the reason, and SHALL NOT include it in any operator or total.

#### Scenario: Missing country
- **WHEN** a reverse-charge gasto has no provider country
- **THEN** it is listed for review with the reason missing country and is not in any operator

#### Scenario: Missing VAT number
- **WHEN** a reverse-charge gasto has provider country IE and no VAT number
- **THEN** it is listed for review with the reason missing VAT number

#### Scenario: Prefix mismatch
- **WHEN** a reverse-charge gasto has provider country IE and VAT number DE123456789
- **THEN** it is listed for review with the reason VAT prefix mismatch

#### Scenario: Gasto without an invoice number
- **WHEN** a flagged gasto has no invoice number
- **THEN** it is still listed, with no invoice number

#### Scenario: Incomes and gastos in one list
- **WHEN** the quarter has one non-subject income and one reverse-charge gasto that both need review
- **THEN** the review list has two items, each saying whether it is an income or a gasto, ordered by date

#### Scenario: Review does not change totals
- **WHEN** the quarter has one qualifying gasto with base 400.00 and one gasto flagged for review with base 90.00
- **THEN** the key I total base is 400.00

#### Scenario: Credit note from the provider
- **WHEN** a provider has a gasto with base 1000.00 and a credit note of -1000.00 in the same quarter
- **THEN** the key I operator is shown with base 0.00 and flagged as having a non-positive total
