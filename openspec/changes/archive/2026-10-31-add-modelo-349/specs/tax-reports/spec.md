# Spec Delta

## ADDED Requirements

### Requirement: Modelo 349 lists the EU businesses the entity provided services to
The system SHALL compute Modelo 349 for one owned entity, year and quarter as one operator per client EU VAT number, with the client's country, VAT number, name, operator key S and the sum of the base amounts of that operator's qualifying incomes, plus the number of operators and the total base. Only services the entity provides are covered.

#### Scenario: Two incomes from one client
- **WHEN** the quarter has two qualifying incomes for the same German VAT number with bases 1000.00 and 500.00
- **THEN** the report has one operator for it with key S and base 1500.00, and the total base is 1500.00

#### Scenario: Two clients
- **WHEN** the quarter has qualifying incomes for an Irish and a French client
- **THEN** the report has two operators, each with its own country, VAT number and base, and the total number of operators is 2

#### Scenario: Client name varies between invoices
- **WHEN** incomes for the same VAT number carry different client names
- **THEN** the operator is named after the most recent of those incomes by issue date

#### Scenario: Nothing to report
- **WHEN** the quarter has no qualifying incomes
- **THEN** the report succeeds with no operators, total base 0.00 and nothing to review

### Requirement: Only non-subject incomes to EU businesses qualify for Modelo 349
The system SHALL treat an income as qualifying only when its operation type is non-subject, its client country is an EU member state other than Spain, and it has a client VAT number whose prefix matches that country.

#### Scenario: Taxable income excluded
- **WHEN** an income to a German client is taxable at 21 %
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Spanish client excluded
- **WHEN** a non-subject income has client country ES
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Non-EU client excluded
- **WHEN** a non-subject income has a client country outside the EU, such as US, GB or CH
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Greek VAT prefix
- **WHEN** a non-subject income has client country GR and VAT number EL123456789
- **THEN** it qualifies

#### Scenario: Prefix and separators normalised
- **WHEN** one income has VAT number "de 123 456 789" and another "DE123456789", both with client country DE
- **THEN** both count towards one operator with VAT number DE123456789

### Requirement: Modelo 349 flags incomes it cannot classify
The system SHALL list for review every non-subject income in the quarter that has no client country, or an EU country other than Spain with no VAT number or a VAT number whose prefix does not match the country, with the income's identity, invoice number, issue date, client name and the reason, and SHALL NOT include it in any operator.

#### Scenario: Missing country
- **WHEN** a non-subject income has no client country
- **THEN** it is listed for review with the reason missing country and is not in any operator

#### Scenario: Missing VAT number
- **WHEN** a non-subject income has client country DE and no VAT number
- **THEN** it is listed for review with the reason missing VAT number

#### Scenario: Prefix mismatch
- **WHEN** a non-subject income has client country DE and VAT number FR12345678901
- **THEN** it is listed for review with the reason VAT prefix mismatch

#### Scenario: Review does not change totals
- **WHEN** the quarter has one qualifying income with base 800.00 and one income flagged for review with base 200.00
- **THEN** the total base is 800.00

### Requirement: Modelo 349 flags operators whose total is not positive
The system SHALL flag for review an operator whose summed base is zero or negative, because AEAT takes such a correction as a rectification and not as an operation, and SHALL still show the operator with its summed base.

#### Scenario: Credit note cancels the invoice
- **WHEN** a client has an income with base 1000.00 and a credit note of -1000.00 in the same quarter
- **THEN** the operator is shown with base 0.00 and flagged as having a non-positive total

#### Scenario: Credit note smaller than the invoice
- **WHEN** a client has an income with base 1000.00 and a credit note of -300.00 in the same quarter
- **THEN** the operator is shown with base 700.00 and is not flagged

### Requirement: Modelo 349 uses calendar quarters and one entity
The system SHALL attribute an income to the calendar quarter of its issue date and SHALL consider only incomes of the requested entity.

#### Scenario: Quarter boundaries
- **WHEN** a qualifying income is issued on 31 March and another on 1 April
- **THEN** the first appears only in Q1 and the second only in Q2

#### Scenario: Other entities excluded
- **WHEN** another entity of the same or a different user has qualifying incomes in the quarter
- **THEN** none of them appears in the report

#### Scenario: Entity not owned
- **WHEN** a user requests the Modelo 349 of an entity owned by someone else
- **THEN** the system responds 404, the same as for an entity that does not exist

#### Scenario: Invalid quarter
- **WHEN** the requested quarter is outside 1 to 4
- **THEN** the system responds 422

### Requirement: Modelo 349 stays consistent with Modelo 303
The system SHALL ensure that the total base of Modelo 349 for a quarter never exceeds the non-subject operations total reported in that quarter's Modelo 303, and SHALL leave every Modelo 303 and Modelo 390 figure unchanged.

#### Scenario: All non-subject incomes are EU services
- **WHEN** every non-subject income in the quarter qualifies for Modelo 349
- **THEN** the Modelo 349 total base equals the Modelo 303 non-subject operations figure

#### Scenario: Some non-subject incomes are outside the EU
- **WHEN** the quarter also has a non-subject income to a US client
- **THEN** the Modelo 349 total base is lower than the Modelo 303 non-subject operations figure by that income's base
