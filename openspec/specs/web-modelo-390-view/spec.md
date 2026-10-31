# web-modelo-390-view Specification

## Purpose

Shows the selected entity's Modelo 390 (annual IVA summary) for a chosen year, as the sum of its four quarterly Modelo 303 results, so the user can check the year against what was filed each quarter. The figures are a draft computed by the backend, not a filed return, and do not cover every box of AEAT's Modelo 390.

## Requirements

### Requirement: The user chooses a year
The system SHALL let the user choose a calendar year, without choosing a quarter, and SHALL show the Modelo 390 for that year of the selected entity, defaulting to the current year.

#### Scenario: Default year
- **WHEN** the user opens the Modelo 390 view
- **THEN** the current year is selected, no quarter control is offered, and that year's figures are shown

#### Scenario: Changing year
- **WHEN** the user selects a different year
- **THEN** the figures shown are those the backend returns for that year, and the view never shows figures for a previous selection under the new label

#### Scenario: Switching entity
- **WHEN** the user switches legal entity while viewing a year
- **THEN** the same year is shown for the newly selected entity

### Requirement: The annual figures follow the Modelo 303 layout
The system SHALL show the year's IVA devengado in fixed rows for 4 %, 10 % and 21 % plus a row for every other rate the backend returns, the total devengado, the total soportado base and deducible cuota, the non-taxable operation figures and the resultado, all as returned by the backend.

#### Scenario: Annual devengado by rate
- **WHEN** the backend returns annual devengado lines at 10 % and 21 %
- **THEN** the 4 %, 10 % and 21 % rows are shown, the 4 % row with base 0.00 and cuota 0.00, and total devengado is the backend's value

#### Scenario: Other rate
- **WHEN** the backend returns an annual devengado line at a rate other than 4 %, 10 % or 21 %
- **THEN** it is shown as its own row with the backend's values

#### Scenario: Annual soportado
- **WHEN** the backend returns a total soportado base and a total deductible soportado cuota for the year
- **THEN** both are shown as returned and not broken down by rate

#### Scenario: No client-side summing
- **WHEN** the annual figures are displayed
- **THEN** none is summed or derived in the browser, including by adding up the quarters

### Requirement: Each quarter's result is shown
The system SHALL show, for each of the four quarters of the year, the Modelo 303 result the backend returns for it, labelled by quarter, and SHALL make clear that the annual resultado is their sum.

#### Scenario: Four quarters
- **WHEN** the backend returns quarterly resultados of 100.00, 50.00, -20.00 and 70.00
- **THEN** the view shows those four values labelled Q1 to Q4 and the annual resultado of 200.00 as returned

#### Scenario: Empty quarters
- **WHEN** a year has entries in only one quarter
- **THEN** the other quarters are shown with the zero values the backend returns

#### Scenario: Negative quarter
- **WHEN** a quarterly resultado is negative
- **THEN** it is shown as negative, not as zero

### Requirement: The view states its limits and draft nature
The system SHALL indicate that the annual summary is the sum of the quarterly Modelo 303 results, that it does not reproduce every box of AEAT's Modelo 390, and that the figures are a draft to check before filing.

#### Scenario: Rollup note
- **WHEN** any Modelo 390 is shown
- **THEN** the view states that the figures are the sum of the year's four quarterly Modelo 303

#### Scenario: Partial form note
- **WHEN** any Modelo 390 is shown
- **THEN** the view states that boxes not derived from the ledgers are not covered

#### Scenario: Draft note
- **WHEN** any Modelo 390 is shown
- **THEN** the view states that the figures are a draft and not a filed return

### Requirement: Loading and failure are distinguishable from zero
The system SHALL show a loading state while the year's figures are fetched and an error state with a way to retry when they cannot be loaded, and SHALL NOT display rate rows, quarterly results, zeros or totals in either case.

#### Scenario: Loading
- **WHEN** the figures for a year are being fetched
- **THEN** no amounts from another year, no fixed rate rows and no default zeros are shown

#### Scenario: Request fails
- **WHEN** the backend responds with an error
- **THEN** the view shows an error with a way to retry and no figures
