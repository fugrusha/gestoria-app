## MODIFIED Requirements

### Requirement: Backend figures are displayed in AEAT order
The system SHALL display ingresos computables, gastos deducibles with the amortizaciones included in them shown as a separate line, rendimiento neto, deducción por gastos de difícil justificación, the gastos of casilla 02, the rendimiento of casilla 03, base del pago fraccionado, pago fraccionado, retenciones soportadas, pagos de trimestres anteriores and the amount to pay, exactly as the backend returns them.

#### Scenario: All figures shown
- **WHEN** the backend returns a Modelo 130 summary
- **THEN** every one of its twelve monetary figures is shown with a label and to the cent

#### Scenario: Amortization shown as part of gastos
- **WHEN** the backend returns amortizaciones of 75.00 within gastos deducibles of 175.00
- **THEN** the view shows gastos deducibles 175.00 and a line labelled as amortizaciones included in it showing 75.00, without presenting 75.00 as an additional deduction

#### Scenario: Casillas 02 and 03 follow the deduction
- **WHEN** the figures are shown
- **THEN** the gastos of casilla 02 and the rendimiento of casilla 03 come after the difícil justificación deduction and before the base del pago fraccionado, and are never derived in the browser

#### Scenario: No client-side recomputation
- **WHEN** figures are displayed
- **THEN** none is derived or adjusted in the browser; each is the backend's value

#### Scenario: Zero or negative figures
- **WHEN** the backend returns a zero amount to pay or a negative rendimiento neto
- **THEN** the value is shown as returned, not hidden or rounded away

## ADDED Requirements

### Requirement: Verified casillas are shown beside their figures
The system SHALL show, beside the label of each Modelo 130 figure whose AEAT casilla is verified, that casilla's number: 01 for ingresos computables, 02 for the gastos of casilla 02, 03 for the rendimiento of casilla 03, 04 for the pago fraccionado, 05 for pagos de trimestres anteriores, 06 for retenciones soportadas and 07 for the amount to pay. A figure with no verified casilla SHALL show none.

#### Scenario: Verified figure
- **WHEN** the figures are shown
- **THEN** ingresos computables shows casilla 01 and the pago fraccionado shows casilla 04

#### Scenario: Figures without a casilla
- **WHEN** the figures are shown
- **THEN** gastos deducibles, amortizaciones, rendimiento neto, the deduction and the base del pago fraccionado show no casilla

#### Scenario: Readable and copyable
- **WHEN** a casilla is shown
- **THEN** it is text, not colour or a tooltip, so a screen reader announces it with the figure and it is visible without hovering or focusing

#### Scenario: Loss quarter
- **WHEN** the rendimiento of casilla 03 is negative
- **THEN** it is shown negative beside casilla 03 while the base del pago fraccionado, which has no casilla, shows 0.00

### Requirement: The view states how casillas 05, 07 and 19 differ from the figures
The system SHALL state, beside the figures, that pagos de trimestres anteriores are recomputed from the ledgers and not read from what was filed, and that the amount to pay is casilla 07 while the amount finally paid is casilla 19, after casillas 13, 15, 16 and 18, which are not computed.

#### Scenario: Earlier payments note
- **WHEN** any Modelo 130 is shown
- **THEN** the view says casilla 05 is recomputed from the ledgers and may differ from the amounts actually filed

#### Scenario: Amount to pay note
- **WHEN** any Modelo 130 is shown
- **THEN** the view says casilla 07 is shown, that the final amount is casilla 19, and that the reductions of casillas 13, 15, 16 and 18 are not applied
