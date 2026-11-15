## ADDED Requirements

### Requirement: Modelo 130 reports the gastos and rendimiento of AEAT's casillas 02 and 03
The system SHALL report, beside its existing figures, the gastos of AEAT's casilla 02 as gastos deducibles plus the difícil justificación deduction, and the rendimiento of casilla 03 as ingresos computables minus that gastos figure, without flooring it at zero. Every existing figure SHALL keep its value.

#### Scenario: Deduction below the cap
- **WHEN** year-to-date ingresos computables are 1000.00 and gastos deducibles are 100.00
- **THEN** the difícil justificación deduction is 45.00, the gastos of casilla 02 are 145.00, the rendimiento of casilla 03 is 855.00, and the base del pago fraccionado is 855.00

#### Scenario: Deduction capped
- **WHEN** year-to-date ingresos computables are 100000.00 and there are no gastos
- **THEN** the deduction is 2000.00, the gastos of casilla 02 are 2000.00 and the rendimiento of casilla 03 is 98000.00

#### Scenario: Loss
- **WHEN** year-to-date gastos deducibles are 300.00 and ingresos computables are 100.00
- **THEN** the deduction is 0.00, the gastos of casilla 02 are 300.00, the rendimiento of casilla 03 is -200.00, and the base del pago fraccionado and the pago fraccionado are 0.00

#### Scenario: Cumulative like the other figures
- **WHEN** Modelo 130 is requested for Q2
- **THEN** both new figures are computed from the year-to-date totals through the end of Q2, not from Q2 alone

#### Scenario: Existing figures unchanged
- **WHEN** any Modelo 130 is requested
- **THEN** ingresos computables, gastos deducibles, amortizaciones, rendimiento neto, the deduction, the base, the pago fraccionado, retenciones, earlier payments and the amount to pay have the values they had before this requirement
