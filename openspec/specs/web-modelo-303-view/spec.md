# web-modelo-303-view Specification

## Purpose

Shows the selected entity's Modelo 303 (quarterly IVA) figures for a chosen year and quarter in the order of AEAT's form, so the user can check them and copy them into the Sede Electrónica. The figures are a draft computed by the backend, not a filed return.

## Requirements

### Requirement: The user chooses a year and quarter
The system SHALL let the user choose a calendar year and a quarter from 1 to 4 and SHALL show the Modelo 303 for that period of the selected entity, defaulting to the current year and quarter.

#### Scenario: Default period
- **WHEN** the user opens the Modelo 303 view
- **THEN** the current year and quarter are selected and their figures are shown

#### Scenario: Changing period
- **WHEN** the user selects a different quarter
- **THEN** the figures shown are those the backend returns for that quarter, and the view never shows figures for a previous selection under the new label

#### Scenario: Switching entity
- **WHEN** the user switches legal entity while viewing a period
- **THEN** the same period is shown for the newly selected entity

### Requirement: IVA devengado is shown in fixed rate rows
The system SHALL show IVA devengado with one row each for the 4 %, 10 % and 21 % rates, each with its base and cuota, followed by one row for every other rate the backend returns, and SHALL show the backend's total devengado.

#### Scenario: All fixed rates present
- **WHEN** the backend returns devengado lines at 10 % (base 500.00, cuota 50.00) and 21 % (base 1000.00, cuota 210.00)
- **THEN** the 10 % and 21 % rows show those values, and total devengado is the backend's 260.00

#### Scenario: Absent fixed rate
- **WHEN** the backend returns no devengado line at 4 %
- **THEN** the 4 % row is still shown, with base 0.00 and cuota 0.00

#### Scenario: Other rate
- **WHEN** the backend returns a devengado line at 0 % with base 300.00 and cuota 0.00
- **THEN** a row for 0 % with those values is shown separately from the fixed rows, and it is not presented as an exempt operation

#### Scenario: No client-side totals
- **WHEN** devengado is displayed
- **THEN** the total shown is the backend's value and no row or total is summed in the browser

### Requirement: IVA soportado deducible is shown as one base and cuota
The system SHALL show IVA soportado deducible as a single total base and a single total cuota, as the backend returns them, and SHALL NOT break it down by rate.

#### Scenario: Soportado totals
- **WHEN** the backend returns a total soportado base of 600.00 and a total deductible soportado cuota of 100.00
- **THEN** the view shows a base of 600.00 and a cuota of 100.00 for IVA soportado deducible

#### Scenario: Partially deductible expense
- **WHEN** the backend returns a total deductible soportado cuota that is lower than the cuota at full deduction
- **THEN** the view shows that lower cuota as returned and does not adjust it

### Requirement: Non-taxable operations are shown separately
The system SHALL show the base of exempt operations, non-subject operations and reverse-charge operations (incomes and gastos separately) as figures apart from the devengado and soportado figures.

#### Scenario: Exempt operations
- **WHEN** the backend returns an exempt operations figure of 800.00
- **THEN** the view shows 800.00 as exempt operations and total devengado is unchanged

#### Scenario: Reverse charge
- **WHEN** the backend returns reverse-charge figures for incomes and for gastos
- **THEN** each is shown with its own label, as a base

#### Scenario: No such operations
- **WHEN** the backend returns zero for a non-taxable figure
- **THEN** it is shown as 0.00

### Requirement: The result is shown as the backend returns it
The system SHALL show the resultado as returned by the backend, labelled as an amount to pay when it is positive and as an amount to offset when it is negative, and SHALL show it unchanged when it is zero.

#### Scenario: Positive result
- **WHEN** the backend returns a resultado of 160.00
- **THEN** it is shown as 160.00 and labelled as an amount to pay

#### Scenario: Negative result
- **WHEN** the backend returns a resultado of -40.00
- **THEN** it is shown as -40.00 and labelled as an amount to offset, not as zero

#### Scenario: Zero result
- **WHEN** the backend returns a resultado of 0.00
- **THEN** it is shown as 0.00

### Requirement: The view states its quarterly and draft nature
The system SHALL indicate that the Modelo 303 covers only the chosen quarter, that negative results from earlier quarters are not carried forward, and that the figures are a draft to check before filing.

#### Scenario: Quarter-only note
- **WHEN** the figures for any quarter are shown
- **THEN** the view makes clear that they cover only the three months of that quarter, not the year to date

#### Scenario: Compensation note
- **WHEN** any Modelo 303 is shown
- **THEN** the view states that amounts to offset from earlier quarters are not applied

#### Scenario: Draft note
- **WHEN** any Modelo 303 is shown
- **THEN** the view states that the figures are a draft and not a filed return

### Requirement: Loading and failure are distinguishable from zero
The system SHALL show a loading state while figures are fetched and an error state with a way to retry when they cannot be loaded, and SHALL NOT display rate rows, zeros or totals in either case.

#### Scenario: Loading
- **WHEN** figures for a period are being fetched
- **THEN** no amounts from another period, no fixed rate rows and no default zeros are shown

#### Scenario: Request fails
- **WHEN** the backend responds with an error
- **THEN** the view shows an error with a way to retry and no figures
