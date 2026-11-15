## RENAMED Requirements

- FROM: `### Requirement: Incomes to review are shown apart from the operators`
- TO: `### Requirement: Incomes and gastos to review are shown apart from the operators`

## MODIFIED Requirements

### Requirement: Operators are listed as the backend returns them
The system SHALL show one row per operator with country, VAT number, name, operator key and base amount, followed by the backend's total base and number of operators for each key, and SHALL NOT sum or regroup anything in the browser.

#### Scenario: Operators shown
- **WHEN** the backend returns a German operator DE123456789 with key S and base 1500.00 and an Irish operator IE6388047V with key I and base 800.00
- **THEN** both rows are shown with country, VAT number, name, their own key and base

#### Scenario: Totals per key
- **WHEN** the backend returns a key S total of 1500.00 with 1 operator and a key I total of 800.00 with 1 operator
- **THEN** each key's total and operator count is shown as the backend returned it, and no figure adds the two keys together

#### Scenario: Identifiers are readable character by character
- **WHEN** a VAT number is shown
- **THEN** it is written in the monospace style used for identifiers

#### Scenario: No client-side totals
- **WHEN** the operators are displayed
- **THEN** each total shown is the backend's value even if it differs from the sum of the rows shown

#### Scenario: Same counterparty under both keys
- **WHEN** the backend returns operators for the same VAT number under key S and under key I
- **THEN** both rows are shown, distinguishable by their key

#### Scenario: No operators
- **WHEN** the backend returns no operators for the quarter
- **THEN** the view says there are no EU operations in the quarter, with both totals 0.00, and does not present this as an error

### Requirement: Incomes and gastos to review are shown apart from the operators
The system SHALL list the entries the backend returns for review, each with whether it is an income or a gasto, its invoice number if any, date, party name and the reason in words, and SHALL flag an operator whose total is not positive, without including either in the operators' totals.

#### Scenario: Incomes to review
- **WHEN** the backend returns an income for review because it has no client country
- **THEN** the view lists its invoice number, issue date and client name with a reason saying the client country is missing, and tells the user to complete it in Ingresos

#### Scenario: Gasto to review
- **WHEN** the backend returns a gasto for review because it has no provider country
- **THEN** the view lists its date and provider name, and its invoice number when it has one, with a reason saying the provider country is missing, and tells the user to complete it in Gastos

#### Scenario: Reasons in words
- **WHEN** the backend returns the reasons missing country, missing VAT number and VAT prefix mismatch for an income and for a gasto
- **THEN** each is shown as its own plain sentence naming the client or the provider as appropriate, not as a code

#### Scenario: Non-positive operator
- **WHEN** the backend flags an operator whose total is 0.00
- **THEN** the operator row is still shown with a visible warning that AEAT takes such a correction as a rectification

#### Scenario: Nothing to review
- **WHEN** the backend returns nothing for review
- **THEN** the view shows no review section

### Requirement: The view states its scope and draft nature
The system SHALL indicate that the Modelo 349 covers the services the entity provided to and bought from EU businesses in the chosen quarter, that goods and rectifications of earlier periods are not included, that a purchase from an EU provider is taken to be a service, and that the figures are a draft to check before filing.

#### Scenario: Scope note
- **WHEN** any Modelo 349 is shown
- **THEN** the view states that it covers services provided to and bought from EU businesses in that quarter and that goods and rectifications are not included

#### Scenario: Purchases are taken as services
- **WHEN** any Modelo 349 is shown
- **THEN** the view states that every reverse-charge gasto from an EU provider is reported as a service, since the app does not tell goods from services

#### Scenario: Quarter attribution note
- **WHEN** any Modelo 349 is shown
- **THEN** the view states that each income is placed in the quarter of its issue date and each gasto in the quarter of its date, whereas AEAT uses the date the IVA accrues, which can fall in another quarter

#### Scenario: Draft note
- **WHEN** any Modelo 349 is shown
- **THEN** the view states that the figures are a draft and not a filed return
