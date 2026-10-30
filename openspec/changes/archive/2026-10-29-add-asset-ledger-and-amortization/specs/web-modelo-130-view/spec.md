# Spec Delta

## MODIFIED Requirements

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
