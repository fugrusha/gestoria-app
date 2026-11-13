# web-modelo-349-view Specification

## Purpose

Shows the selected entity's Modelo 349 (EU operations summary) for a chosen year and quarter, covering the services it provided to EU businesses, so the user can check the operators and copy their values into the Sede Electrónica. The figures are a draft computed by the backend, not a filed return.

## Requirements

### Requirement: The user chooses a year and quarter
The system SHALL let the user choose a calendar year and a quarter from 1 to 4 and SHALL show the Modelo 349 for that period of the selected entity, defaulting to the current year and quarter.

#### Scenario: Default period
- **WHEN** the user opens the Modelo 349 view
- **THEN** the current year and quarter are selected and their operators are shown

#### Scenario: Changing period
- **WHEN** the user selects a different quarter
- **THEN** the operators shown are those the backend returns for that quarter, and the view never shows operators for a previous selection under the new label

#### Scenario: Switching entity
- **WHEN** the user switches legal entity while viewing a period
- **THEN** the same period is shown for the newly selected entity

### Requirement: Operators are listed as the backend returns them
The system SHALL show one row per operator with country, VAT number, name, operator key and base amount, followed by the backend's total base and number of operators, and SHALL NOT sum or regroup anything in the browser.

#### Scenario: Operators shown
- **WHEN** the backend returns a German operator DE123456789 with base 1500.00 and an Irish operator IE6388047V with base 800.00
- **THEN** both rows are shown with country, VAT number, name, key S and base, and the total base is the backend's value

#### Scenario: Identifiers are readable character by character
- **WHEN** a VAT number is shown
- **THEN** it is written in the monospace style used for identifiers

#### Scenario: No client-side totals
- **WHEN** the operators are displayed
- **THEN** the total shown is the backend's value even if it differs from the sum of the rows shown

#### Scenario: No operators
- **WHEN** the backend returns no operators for the quarter
- **THEN** the view says there are no EU operations in the quarter, with the total base 0.00, and does not present this as an error

### Requirement: Each operator's values can be copied
The system SHALL offer to copy an operator's VAT number and base amount in the format the Sede Electrónica takes, and SHALL say when a value has been copied or could not be.

#### Scenario: Copy a base
- **WHEN** the user copies an operator with base 1500.00
- **THEN** 1500,00 is placed on the clipboard and a status message names the copied value

#### Scenario: Copy a VAT number
- **WHEN** the user copies an operator's VAT number
- **THEN** the VAT number is placed on the clipboard exactly as shown

#### Scenario: Copy fails
- **WHEN** the browser refuses the copy
- **THEN** a message tells the user to select and copy the value by hand, and no copied message is shown

#### Scenario: Period changes
- **WHEN** the user changes the period after copying
- **THEN** the copied message disappears

### Requirement: Incomes to review are shown apart from the operators
The system SHALL list the incomes the backend returns for review, each with invoice number, issue date, client name and the reason in words, and SHALL flag an operator whose total is not positive, without including either in the operators' total.

#### Scenario: Incomes to review
- **WHEN** the backend returns an income for review because it has no client country
- **THEN** the view lists its invoice number, issue date and client name with a reason saying the client country is missing, and tells the user to complete it in Ingresos

#### Scenario: Reasons in words
- **WHEN** the backend returns the reasons missing country, missing VAT number and VAT prefix mismatch
- **THEN** each is shown as its own plain sentence, not as a code

#### Scenario: Non-positive operator
- **WHEN** the backend flags an operator whose total is 0.00
- **THEN** the operator row is still shown with a visible warning that AEAT takes such a correction as a rectification

#### Scenario: Nothing to review
- **WHEN** the backend returns nothing for review
- **THEN** the view shows no review section

### Requirement: The view states its scope and draft nature
The system SHALL indicate that the Modelo 349 covers only services the entity provided to EU businesses in the chosen quarter, that purchases of services, goods and rectifications of earlier periods are not included, and that the figures are a draft to check before filing.

#### Scenario: Scope note
- **WHEN** any Modelo 349 is shown
- **THEN** the view states that it covers only services provided to EU businesses in that quarter and that purchases of services, goods and rectifications are not included

#### Scenario: Quarter attribution note
- **WHEN** any Modelo 349 is shown
- **THEN** the view states that each income is placed in the quarter of its issue date, whereas AEAT uses the date the IVA accrues, which can fall in another quarter

#### Scenario: Draft note
- **WHEN** any Modelo 349 is shown
- **THEN** the view states that the figures are a draft and not a filed return

### Requirement: Loading and failure are distinguishable from no operations
The system SHALL show a loading state while the report is fetched and an error state with a way to retry when it cannot be loaded, and SHALL NOT display operators, zeros or the no-operations message in either case.

#### Scenario: Loading
- **WHEN** the report for a period is being fetched
- **THEN** no operators from another period, no total and no no-operations message are shown

#### Scenario: Request fails
- **WHEN** the backend responds with an error
- **THEN** the view shows an error with a way to retry and no operators or amounts

### Requirement: Modelo 349 is reachable from the main navigation
The system SHALL offer a Modelo 349 link in the intra-EU operations group of the main navigation (headed "Operaciones intracomunitarias" in Spanish and "Intra-EU operations" in English) for signed-in users and SHALL serve the view at `/modelo-349` behind the same session and entity gate as the other Modelo views.

#### Scenario: Navigate to Modelo 349
- **WHEN** a signed-in user with a selected entity follows the Modelo 349 link
- **THEN** the view opens and the link is marked as the current page

#### Scenario: Grouped by tax
- **WHEN** a signed-in user looks at the main navigation
- **THEN** the Modelo 349 link is the only link under the intra-EU operations heading and appears in neither the IRPF nor the IVA group

#### Scenario: Signed out
- **WHEN** a visitor without a session opens `/modelo-349`
- **THEN** they are sent to the sign-in page

### Requirement: The view reads in the user's language
The system SHALL show every label, note and reason in the chosen interface language, Spanish by default, and SHALL format amounts and the issue dates of incomes for review by that language's conventions.

#### Scenario: Spanish by default
- **WHEN** the view is opened without a language choice
- **THEN** its text is Spanish, amounts use the decimal comma with grouping and dates are DD/MM/YYYY

#### Scenario: English
- **WHEN** the user switches to English
- **THEN** the labels, notes and review reasons are English, fiscal terms such as Modelo, IVA and NIF-IVA stay Spanish, and amounts use the decimal point
