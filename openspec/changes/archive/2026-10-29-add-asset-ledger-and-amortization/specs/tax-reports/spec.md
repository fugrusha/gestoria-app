# Spec Delta

## ADDED Requirements

### Requirement: Modelo 130 deducts asset amortization
The system SHALL include the year-to-date amortization of the entity's assets in Modelo 130's gastos deducibles, SHALL report that amortization as its own figure, and SHALL leave Modelo 303 and Modelo 390 unchanged by it.

#### Scenario: Amortization added to gastos
- **WHEN** Q1 has income base 1000.00 and expense base 100.00, and the entity has an asset whose year-to-date amortization at the end of Q1 is 75.00
- **THEN** the amortization figure is 75.00, gastos deducibles are 175.00 and rendimiento neto is 825.00

#### Scenario: No assets
- **WHEN** the entity has no assets
- **THEN** the amortization figure is 0.00 and every other Modelo 130 figure is as it would be from incomes and expenses alone

#### Scenario: Other entities excluded
- **WHEN** the user owns two entities and only one has assets
- **THEN** the other entity's Modelo 130 has an amortization figure of 0.00

#### Scenario: IVA reports unaffected
- **WHEN** the entity has assets
- **THEN** its Modelo 303 and Modelo 390 are identical to what they would be without the assets

#### Scenario: Earlier payments are recomputed with amortization
- **WHEN** Modelo 130 is requested for Q2 of a year in which an asset amortizes
- **THEN** the amounts to pay recomputed for earlier quarters also include that asset's amortization for those quarters

### Requirement: Amortization starts in the quarter of acquisition
The system SHALL count no amortization for an asset in any period that ends before the quarter in which it was acquired, whatever its method.

#### Scenario: Not yet acquired
- **WHEN** a period ends before the quarter in which an asset was acquired
- **THEN** the asset contributes 0.00 whatever its method

### Requirement: The acquisition year follows the asset's method
The system SHALL count, in the year of acquisition, the portion of the annual amortization given by the asset's method: months from the acquisition month through the end of the period out of 12 for monthly, quarters from the acquisition quarter through the period out of 4 for quarterly, and the whole annual amount for full year.

#### Scenario: Monthly in the acquisition year
- **WHEN** an asset acquired 15 August 2025 with annual amortization 300.00 and the monthly method is evaluated for Q2, Q3 and Q4 of 2025
- **THEN** its year-to-date amortization is 0.00, 50.00 and 125.00

#### Scenario: Quarterly in the acquisition year
- **WHEN** the same asset uses the quarterly method
- **THEN** its year-to-date amortization is 75.00 at the end of Q3 2025 and 150.00 at the end of Q4 2025

#### Scenario: Full year in the acquisition year
- **WHEN** the same asset uses the full-year method
- **THEN** its year-to-date amortization is 0.00 at the end of Q2 2025 and 300.00 at the end of Q3 and Q4 2025

#### Scenario: Rounding
- **WHEN** an asset with annual amortization 100.00 and the monthly method is acquired in December and evaluated for Q4 of that year
- **THEN** its amortization is 8.33, rounded half-up to the cent before being added to other assets'

### Requirement: Later years count a quarter per quarter
The system SHALL count, in every year after the year of acquisition, Q/4 of the annual amortization at the end of quarter Q, whatever the asset's method.

#### Scenario: Year after acquisition
- **WHEN** the asset acquired 15 August 2025 with annual amortization 300.00 is evaluated for Q1 and Q2 of 2026, whatever its method
- **THEN** its year-to-date amortization is 75.00 and 150.00

### Requirement: Amortization never exceeds the acquisition cost
The system SHALL cap an asset's amortization so that the total counted across all years up to the end of the requested period never exceeds its acquisition cost, and SHALL count nothing further once the cost is exhausted.

#### Scenario: Final year capped
- **WHEN** an asset acquired 15 August 2025 with cost 1200.00, annual amortization 300.00 and the monthly method is evaluated for Q2 and Q3 of 2029
- **THEN** its year-to-date amortization is 150.00 and 175.00, and 175.00 again for Q4 2029

#### Scenario: Fully amortized
- **WHEN** the same asset is evaluated for any quarter of 2030
- **THEN** its amortization is 0.00

#### Scenario: Cap is judged across years
- **WHEN** Modelo 130 is requested for a quarter in a year after the acquisition year
- **THEN** the amount counted in that year is limited by what remains of the cost after the earlier years' amortization, as their method would have counted it
