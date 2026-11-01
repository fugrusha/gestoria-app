# Spec Delta

## ADDED Requirements

### Requirement: Modelo 130 counts a gasto that has an asset only through its amortization
The system SHALL leave a gasto that has an asset out of Modelo 130's gastos deducibles, so that the price of the purchase is deducted only as the asset's year-to-date amortization.

#### Scenario: Laptop deducted through amortization
- **WHEN** Q1 has income base 5000.00, a gasto of base 1500.00 with an asset whose year-to-date amortization at the end of Q1 is 75.00, and no other gastos
- **THEN** the amortization figure is 75.00, gastos deducibles are 75.00 and rendimiento neto is 4925.00

#### Scenario: Not deducted twice
- **WHEN** the same quarter is computed with the gasto and its asset
- **THEN** gastos deducibles do not include the 1500.00 base of the gasto

#### Scenario: Other gastos unaffected
- **WHEN** the quarter also has a gasto of base 100.00 without an asset
- **THEN** gastos deducibles are 175.00

#### Scenario: Asset deleted
- **WHEN** the asset of that gasto is deleted
- **THEN** the gasto counts in Modelo 130 as a current gasto again, for every quarter

#### Scenario: Earlier quarters recomputed
- **WHEN** Modelo 130 is requested for Q2 and the gasto with an asset is dated in Q1
- **THEN** the amount to pay recomputed for Q1 also leaves the gasto's base out

#### Scenario: Standalone asset
- **WHEN** an asset has no gasto
- **THEN** Modelo 130 counts its amortization exactly as before

### Requirement: Modelo 303 and Modelo 390 count a gasto that has an asset like any other gasto
The system SHALL include a gasto that has an asset in Modelo 303 and Modelo 390 by its own date, IVA rate and deductible percentage, once, whatever the asset's amortization schedule.

#### Scenario: IVA soportado in the invoice quarter
- **WHEN** a taxable gasto of base 1500.00 at 21 % IVA and 100 % deductible, with an asset, is dated in Q1
- **THEN** Modelo 303 for Q1 shows base 1500.00 and soportado cuota 315.00 in its 21 % row and in the totals

#### Scenario: Not repeated in later quarters
- **WHEN** Modelo 303 is requested for the quarters after the invoice date, while the asset keeps amortizing
- **THEN** none of them includes that gasto

#### Scenario: Annual rollup
- **WHEN** Modelo 390 is requested for the year of the invoice
- **THEN** its soportado figures include the 1500.00 base and 315.00 cuota once

#### Scenario: Result independent of the asset
- **WHEN** the asset of that gasto is deleted
- **THEN** Modelo 303 and Modelo 390 are unchanged
