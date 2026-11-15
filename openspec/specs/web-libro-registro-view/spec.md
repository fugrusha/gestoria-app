# web-libro-registro-view Specification

## Purpose

Lets the user choose a year and quarter, read what the libro registro file for the selected entity would hold and what blocks it, and download it. Every figure is the backend's; the screen computes nothing and files nothing.

## Requirements

### Requirement: The screen is reached from the main navigation
The system SHALL offer a "Libro registro" item in the main navigation, at its own route under the entity gate, so it renders only once the user's entity list has loaded and is not empty.

#### Scenario: Navigation
- **WHEN** the user opens the navigation
- **THEN** a Libro registro item is present and leads to the screen

#### Scenario: No entity yet
- **WHEN** the user has no legal entity
- **THEN** the screen is not shown and the first-entity state is, as for every other entity screen

### Requirement: The user chooses a year and quarter
The system SHALL let the user choose a calendar year and a quarter from 1 to 4, defaulting to the current year and quarter, and SHALL show the preview the backend returns for that period of the selected entity.

#### Scenario: Default period
- **WHEN** the user opens the screen
- **THEN** the current year and quarter are selected and their preview is requested

#### Scenario: Changing period
- **WHEN** the user selects another quarter
- **THEN** the preview shown is the one for that quarter, and never one for a previous selection under the new label

#### Scenario: Switching entity
- **WHEN** the user switches legal entity
- **THEN** the same period is shown for the newly selected entity

### Requirement: The preview is shown as the backend returns it
The system SHALL show the number of rows of each kind and the file's computable income and deductible expense with the Modelo 130 figures beside them, taken as the backend returns them, and SHALL NOT sum or recompute any amount in the browser.

#### Scenario: Counts and totals
- **WHEN** the preview has 9 ingresos, 47 gastos and 3 amortizaciones
- **THEN** the three counts and the totals are shown

#### Scenario: Matching figures
- **WHEN** the file's totals equal the Modelo 130's figures
- **THEN** the screen says they match

#### Scenario: Different figures
- **WHEN** the file's computable income or deductible expense differs from the Modelo 130's
- **THEN** a warning says the two differ and shows both values, and the download is not disabled for that reason

#### Scenario: Loading and failure
- **WHEN** the preview is loading or has failed
- **THEN** no counts or totals are shown as zeros; a loading state or an error with a retry is shown instead

### Requirement: What needs review is listed with a reason
The system SHALL list every entry the backend says cannot be placed, with its kind, number or name, date and a sentence for its reason in the user's language, and SHALL say that the file cannot be downloaded until the list is empty.

#### Scenario: Entries listed
- **WHEN** the backend lists a gasto with the reason that its country is missing
- **THEN** the screen shows the gasto's name and date with a sentence saying its provider's country is missing

#### Scenario: Entity problem
- **WHEN** the backend lists the entity itself because its activity is missing
- **THEN** the screen says so and points to the entity settings

#### Scenario: Nothing to review
- **WHEN** the review list is empty
- **THEN** the screen says the file is ready and shows no review section

### Requirement: The file is downloaded, not opened
The system SHALL offer a download button enabled only when the backend says the file is ready, SHALL fetch the file through the authenticated client, and SHALL save it under the name the backend suggests.

#### Scenario: Ready
- **WHEN** the file is ready and the user presses Download
- **THEN** the workbook is fetched with the bearer token and saved under the suggested file name

#### Scenario: Not ready
- **WHEN** the review list is not empty
- **THEN** the Download button is disabled and the reason is stated next to it

#### Scenario: Download fails
- **WHEN** the file request fails or answers 409
- **THEN** a message says the file could not be produced, the preview is reloaded, and no file is saved

### Requirement: The screen follows the app's language and design rules
The system SHALL show every string in the user's language (Spanish by default, English alternative) with fiscal terms left in Spanish, SHALL show amounts and dates in the app's formats, and SHALL follow the visual and accessibility rules of the design document.

#### Scenario: Spanish
- **WHEN** the language is Spanish
- **THEN** the labels, the reason sentences and the amounts (1.234,56) are in Spanish formats

#### Scenario: English
- **WHEN** the language is English
- **THEN** the labels and the reason sentences are in English, the terms IVA, IRPF and Modelo stay Spanish, and amounts read 1,234.56

#### Scenario: Reasons are complete
- **WHEN** the backend adds a reason the screen has no sentence for
- **THEN** the build or the catalogue test fails rather than a raw key being shown
