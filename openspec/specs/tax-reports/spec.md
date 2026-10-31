# tax-reports Specification

## Purpose

Computes draft Modelo 130, Modelo 303 and Modelo 390 figures from an entity's ledgers so the user can check them and enter them manually into AEAT's Sede Electrónica. Output is a draft for review, not a filed return.

## Requirements

### Requirement: Reports are computed per entity and period
The system SHALL compute each report for one owned entity and one calendar year, using calendar quarters Q1 to Q4 attributed by income issue date and expense date.

#### Scenario: Quarter boundaries
- **WHEN** an income is dated 31 March and another 1 April
- **THEN** the first counts in Q1 and the second in Q2

#### Scenario: Invalid quarter
- **WHEN** a report is requested with a quarter outside 1 to 4
- **THEN** the system responds 422

#### Scenario: Other entities excluded
- **WHEN** the user owns two entities with entries in the same quarter
- **THEN** each report includes only its own entity's entries

### Requirement: Modelo 130 is cumulative year-to-date
The system SHALL compute Modelo 130 for quarter Q from entries dated 1 January through the end of Q, not from quarter Q alone.

#### Scenario: Second quarter includes first
- **WHEN** Q1 has income base 1000.00 and expense base 100.00, Q2 has the same, and Modelo 130 is requested for Q2
- **THEN** ingresos computables are 2000.00 and gastos deducibles are 200.00

#### Scenario: First quarter equals its own totals
- **WHEN** Modelo 130 is requested for Q1
- **THEN** the year-to-date totals equal the Q1 totals

### Requirement: Modelo 130 applies the 5% difficult-to-justify deduction
The system SHALL deduct 5% of positive year-to-date net income as gastos de difícil justificación, capped at EUR 2,000.00 per year, before applying the 20% rate.

#### Scenario: Deduction below the cap
- **WHEN** year-to-date net income is 900.00
- **THEN** the deduction is 45.00 and the base for the 20% rate is 855.00

#### Scenario: Deduction capped
- **WHEN** year-to-date net income is 100000.00
- **THEN** the deduction is 2000.00

#### Scenario: Negative net income
- **WHEN** year-to-date expenses exceed income
- **THEN** the deduction is 0.00 and the pago fraccionado is 0.00

### Requirement: Modelo 130 nets earlier payments and withholdings
The system SHALL compute the amount to pay as 20% of the reduced year-to-date base, minus year-to-date retenciones soportadas, minus the amounts to pay computed for earlier quarters of the same year, floored at 0.00.

#### Scenario: First quarter
- **WHEN** Q1 has income base 1000.00 at 15% withholding and expense base 100.00
- **THEN** the pago fraccionado is 171.00, retenciones are 150.00 and the amount to pay is 21.00

#### Scenario: Second quarter nets Q1
- **WHEN** Q2 repeats Q1's figures and Modelo 130 is requested for Q2
- **THEN** the pago fraccionado is 342.00, retenciones are 300.00, the Q1 payment of 21.00 is subtracted, and the amount to pay is 21.00

#### Scenario: Never negative
- **WHEN** retenciones plus earlier payments exceed the pago fraccionado
- **THEN** the amount to pay is 0.00

### Requirement: Modelo 303 applies deductible percentage to IVA soportado
The system SHALL compute deductible IVA soportado for each expense as its IVA amount multiplied by its deductible percentage.

#### Scenario: Partially deductible expense
- **WHEN** an expense has base 100.00, IVA 21% and deductible percentage 50%
- **THEN** the IVA soportado deductible is 10.50

#### Scenario: Fully deductible default
- **WHEN** an expense has the default deductible percentage
- **THEN** its full IVA amount counts as soportado

### Requirement: Modelo 303 breaks IVA down by rate
The system SHALL report, for the quarter only, taxable base and cuota for devengado and for soportado separately at 4%, 10% and 21%, grouping other rates under their own value.

#### Scenario: Mixed rates
- **WHEN** the quarter has incomes at 21% base 1000.00 and 10% base 500.00
- **THEN** the report shows 21% base 1000.00 cuota 210.00 and 10% base 500.00 cuota 50.00, and devengado total 260.00

#### Scenario: Result
- **WHEN** devengado total is 260.00 and deductible soportado total is 100.00
- **THEN** the resultado is 160.00

#### Scenario: Negative result
- **WHEN** deductible soportado exceeds devengado
- **THEN** the resultado is negative and is reported as such

### Requirement: Modelo 303 reports non-taxable operations separately
The system SHALL report the total base of exempt, non-subject and reverse-charge operations as separate figures that do not contribute to the taxable-rate breakdown.

#### Scenario: Exempt income
- **WHEN** the quarter has an exempt income with base 800.00
- **THEN** the exempt operations figure is 800.00 and devengado is unchanged

#### Scenario: Zero-rate taxable not counted as exempt
- **WHEN** the quarter has a taxable income at 0% with base 300.00
- **THEN** it appears under the 0% rate row, not under exempt

### Requirement: Modelo 390 is the annual rollup of Modelo 303
The system SHALL compute Modelo 390 for a year by summing the four quarterly Modelo 303 results, by rate and in total.

#### Scenario: Four quarters summed
- **WHEN** the four quarterly resultados are 100.00, 50.00, -20.00 and 70.00
- **THEN** the annual resultado is 200.00

#### Scenario: Empty quarters
- **WHEN** a year has entries in only one quarter
- **THEN** the other quarters contribute zero and the report still succeeds

### Requirement: Report amounts use two-decimal exact arithmetic
The system SHALL compute and return all monetary report figures as decimals rounded to two places, never as binary floating point.

#### Scenario: Exact decimals
- **WHEN** a report totals many entries with fractional cents
- **THEN** each returned figure is a two-decimal string equal to the exact decimal sum, rounded half-up on each entry's own derived amount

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

### Requirement: Modelo 303 reports the total soportado base
The system SHALL report, for the quarter, the total taxable base of IVA soportado as the sum of the full base amounts of the entity's taxable expenses, alongside the total deductible soportado cuota.

#### Scenario: Sum across rates
- **WHEN** the quarter has taxable expenses at 21 % with base 400.00 and at 10 % with base 200.00
- **THEN** the total soportado base is 600.00

#### Scenario: Partially deductible expense
- **WHEN** an expense has base 100.00, IVA 21 % and deductible percentage 50 %
- **THEN** its full base of 100.00 is counted in the total soportado base and its deductible cuota is 10.50

#### Scenario: Non-taxable expenses excluded
- **WHEN** the quarter has an exempt, non-subject or reverse-charge expense with base 300.00
- **THEN** the total soportado base does not include it

#### Scenario: No expenses
- **WHEN** the quarter has no taxable expenses
- **THEN** the total soportado base is 0.00

### Requirement: Modelo 390 reports the annual total soportado base
The system SHALL report, for the year, the total soportado base as the sum of the four quarterly Modelo 303 total soportado bases, and SHALL include each quarter's own value in its quarterly Modelo 303.

#### Scenario: Four quarters summed
- **WHEN** the four quarterly total soportado bases are 100.00, 0.00, 250.00 and 50.00
- **THEN** the annual total soportado base is 400.00

#### Scenario: Quarterly values present
- **WHEN** Modelo 390 is requested for a year
- **THEN** each of its four quarterly summaries carries its own total soportado base
