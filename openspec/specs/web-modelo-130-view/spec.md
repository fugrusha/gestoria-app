# web-modelo-130-view Specification

## Purpose

Shows the selected entity's Modelo 130 figures for a chosen year and quarter in the order of AEAT's form, so the user can check them and copy them into the Sede Electrónica. The figures are a draft computed by the backend, not a filed return.

## Requirements

### Requirement: The user chooses a year and quarter
The system SHALL let the user choose a calendar year and a quarter from 1 to 4 and SHALL show the Modelo 130 for that period of the selected entity, defaulting to the current year and quarter.

#### Scenario: Default period
- **WHEN** the user opens the Modelo 130 view
- **THEN** the current year and quarter are selected and their figures are shown

#### Scenario: Changing period
- **WHEN** the user selects a different quarter
- **THEN** the figures shown are those the backend returns for that quarter, and the view never shows figures for a previous selection under the new label

#### Scenario: Switching entity
- **WHEN** the user switches legal entity while viewing a period
- **THEN** the same period is shown for the newly selected entity

### Requirement: Backend figures are displayed in AEAT order
The system SHALL display ingresos computables, gastos deducibles with the amortizaciones included in them shown as a separate line, rendimiento neto, deducción por gastos de difícil justificación, base del pago fraccionado, pago fraccionado, retenciones soportadas, pagos de trimestres anteriores and the amount to pay, exactly as the backend returns them.

#### Scenario: All figures shown
- **WHEN** the backend returns a Modelo 130 summary
- **THEN** every one of its ten monetary figures is shown with a label and to the cent

#### Scenario: Amortization shown as part of gastos
- **WHEN** the backend returns amortizaciones of 75.00 within gastos deducibles of 175.00
- **THEN** the view shows gastos deducibles 175.00 and a line labelled as amortizaciones included in it showing 75.00, without presenting 75.00 as an additional deduction

#### Scenario: No client-side recomputation
- **WHEN** figures are displayed
- **THEN** none is derived or adjusted in the browser; each is the backend's value

#### Scenario: Zero or negative figures
- **WHEN** the backend returns a zero amount to pay or a negative rendimiento neto
- **THEN** the value is shown as returned, not hidden or rounded away

### Requirement: The view states its cumulative and draft nature
The system SHALL indicate that Modelo 130 is year-to-date through the chosen quarter and that the figures are a draft to check before filing.

#### Scenario: Cumulative note
- **WHEN** the figures for a quarter after Q1 are shown
- **THEN** the view makes clear that they cover 1 January through the end of that quarter

#### Scenario: Draft note
- **WHEN** any Modelo 130 is shown
- **THEN** the view states that the figures are a draft and not a filed return

### Requirement: Loading and failure are distinguishable from zero
The system SHALL show a loading state while figures are fetched and an error state when they cannot be loaded, and SHALL NOT display zeros in either case.

#### Scenario: Loading
- **WHEN** figures for a period are being fetched
- **THEN** no amounts from another period or default zeros are shown

#### Scenario: Request fails
- **WHEN** the backend responds with an error
- **THEN** the view shows an error with a way to retry
