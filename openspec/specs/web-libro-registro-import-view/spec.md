# web-libro-registro-import-view Specification

## Purpose

Lets the user choose a libro registro workbook, read what importing it into the selected entity would add and what blocks it, check the file's figures against the app's, and confirm the import. Every figure and every count is the backend's; the screen computes nothing and files nothing.

## Requirements

### Requirement: The screen is reached from the main navigation
The system SHALL offer an import item in the main navigation beside the libro registro export, at its own route under the entity gate, so it renders only once the user's entity list has loaded and is not empty.

#### Scenario: Navigation
- **WHEN** the user opens the navigation
- **THEN** an import item is present next to the export item and leads to the screen

#### Scenario: No entity yet
- **WHEN** the user has no legal entity
- **THEN** the screen is not shown and the first-entity state is, as for every other entity screen

### Requirement: The screen says a first migration belongs in a new entity
The system SHALL state on the screen, before a file is chosen, that importing a first migration into a new entity is recommended because an import cannot be undone and deleting that entity is the way back, and SHALL name the selected entity as the destination.

#### Scenario: Notice
- **WHEN** the user opens the screen
- **THEN** the notice and the name of the selected entity are shown above the file choice

#### Scenario: Switching entity
- **WHEN** the user switches legal entity
- **THEN** the destination name changes and any chosen file and report are cleared

### Requirement: Choosing a file requests a dry run
The system SHALL let the user choose one `.xlsx` file and SHALL send it to the backend with `dry_run=true` through the authenticated client, showing a loading state meanwhile, and SHALL NOT save anything at that point.

#### Scenario: File chosen
- **WHEN** the user chooses a workbook
- **THEN** the file is uploaded as a dry run and the report is shown when it arrives

#### Scenario: Another file
- **WHEN** the user chooses a different file
- **THEN** the previous report is discarded and the new file's dry run is shown, never the old report under the new name

#### Scenario: Refused upload
- **WHEN** the backend answers 413 or 422
- **THEN** a message says the file is too large or is not a libro registro workbook, and no report is shown

### Requirement: The report is shown as the backend returns it
The system SHALL show, per sheet, the numbers of rows read, new, already present and different as returned, and SHALL NOT sum or recompute any amount or count in the browser.

#### Scenario: Counts
- **WHEN** the backend returns 9 incomes and 47 gastos, all new
- **THEN** both sheets show their counts and the new rows

#### Scenario: Already present
- **WHEN** 61 rows are already present and 19 are new
- **THEN** the screen shows both numbers and says the 61 will be skipped

#### Scenario: Loading and failure
- **WHEN** the report is loading or the request failed
- **THEN** no counts are shown as zeros; a loading state or an error with a retry is shown instead

### Requirement: Errors are listed and block the import
The system SHALL list every error the backend returns with its sheet, row, number or name and a sentence for its reason in the user's language, SHALL disable the Import button while any error is listed, and SHALL say that nothing is saved until the file has none.

#### Scenario: Error listed
- **WHEN** the backend lists a gasto row 12 with `date_invalid`
- **THEN** the screen shows the sheet, row 12, the provider's name and a sentence saying the date is not valid

#### Scenario: Import disabled
- **WHEN** at least one error is listed
- **THEN** the Import button is disabled and the reason is stated next to it

#### Scenario: Reasons are complete
- **WHEN** the backend adds an error or warning reason the screen has no sentence for
- **THEN** the build or the catalogue test fails rather than a raw key being shown

### Requirement: Warnings are listed and do not block
The system SHALL list every warning with its row and a sentence for its reason, including the default that was applied, and SHALL leave the Import button enabled for a file that has warnings and no error.

#### Scenario: Warning listed
- **WHEN** the backend lists `cuota_differs` for seven gastos
- **THEN** the screen lists the seven rows with a sentence saying the cuota differs from the app's by a cent or more

#### Scenario: Only warnings
- **WHEN** the report has warnings and no error
- **THEN** the Import button is enabled

### Requirement: The reconciliation is shown per quarter
The system SHALL show, for each year and quarter the backend returns, the file's figures beside the app's Modelo 130 and 303 figures for the resulting ledger, as returned and formatted, with the rows that explain each difference, and SHALL flag a difference without disabling the Import button for it.

#### Scenario: Matching
- **WHEN** the figures of a quarter are equal
- **THEN** the screen says they match

#### Scenario: Different
- **WHEN** the soportado cuota differs by 0.07
- **THEN** both values and the explaining rows are shown, flagged as a difference, and Import stays enabled

### Requirement: The import is confirmed and saved
The system SHALL offer an Import button, enabled only when the report holds no error, that uploads the same file with `dry_run=false` through the authenticated client and, when the backend saves it, shows the final counts and links to the gastos and ingresos screens.

#### Scenario: Import
- **WHEN** the user presses Import on a report without errors
- **THEN** the file is uploaded with `dry_run=false` and a confirmation with the saved counts is shown

#### Scenario: Import refused
- **WHEN** the backend answers 409 or the request fails
- **THEN** a message says nothing was saved, the dry run is requested again, and no success is shown

#### Scenario: Not twice
- **WHEN** the import is in progress
- **THEN** the Import button is disabled so the file cannot be sent twice

### Requirement: The screen follows the app's language and design rules
The system SHALL show every string in the user's language (Spanish by default, English alternative) with fiscal terms left in Spanish, SHALL show amounts and dates in the app's formats, and SHALL follow the visual and accessibility rules of the design document.

#### Scenario: Spanish
- **WHEN** the language is Spanish
- **THEN** the labels, the notice, the reason sentences and the amounts (1.234,56) are in Spanish formats

#### Scenario: English
- **WHEN** the language is English
- **THEN** the labels and the reason sentences are in English, the terms IVA, IRPF and Modelo stay Spanish, and amounts read 1,234.56
