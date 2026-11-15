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

### Requirement: Modelo 349 lists the EU operators the entity provided services to or bought services from
The system SHALL compute Modelo 349 for one owned entity, year and quarter as one operator per key and EU VAT number, with the operator's country, VAT number, name, key and the sum of the base amounts of its qualifying entries: key S for services the entity provides (incomes), key I for services it buys (gastos). The report SHALL carry one total base and operator count per key, S and I, each 0.00 and 0 when the key has no operators.

#### Scenario: Two incomes from one client
- **WHEN** the quarter has two qualifying incomes for the same German VAT number with bases 1000.00 and 500.00
- **THEN** the report has one key S operator for it with base 1500.00, and the key S total base is 1500.00

#### Scenario: Two clients
- **WHEN** the quarter has qualifying incomes for an Irish and a French client
- **THEN** the report has two key S operators, each with its own country, VAT number and base, and the key S operator count is 2

#### Scenario: Two gastos from one provider
- **WHEN** the quarter has two qualifying gastos for the same Irish VAT number with bases 200.00 and 100.00
- **THEN** the report has one key I operator for it with base 300.00, and the key I total base is 300.00

#### Scenario: Same counterparty on both sides
- **WHEN** the quarter has a qualifying income and a qualifying gasto for the same German VAT number
- **THEN** the report has two operators for it, one with key S and one with key I, each with its own base, and neither total includes the other

#### Scenario: Client name varies between invoices
- **WHEN** incomes, or gastos, for the same key and VAT number carry different names
- **THEN** the operator is named after the most recent of those entries by date

#### Scenario: Nothing to report
- **WHEN** the quarter has no qualifying incomes or gastos
- **THEN** the report succeeds with no operators, both totals 0.00 with 0 operators, and nothing to review

### Requirement: Only non-subject incomes to EU businesses qualify for Modelo 349
The system SHALL treat an income as qualifying only when its operation type is non-subject, its client country is an EU member state other than Spain, and it has a client VAT number whose prefix matches that country.

#### Scenario: Taxable income excluded
- **WHEN** an income to a German client is taxable at 21 %
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Spanish client excluded
- **WHEN** a non-subject income has client country ES
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Non-EU client excluded
- **WHEN** a non-subject income has a client country outside the EU, such as US, GB or CH
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Greek VAT prefix
- **WHEN** a non-subject income has client country GR and VAT number EL123456789
- **THEN** it qualifies

#### Scenario: Prefix and separators normalised
- **WHEN** one income has VAT number "de 123 456 789" and another "DE123456789", both with client country DE
- **THEN** both count towards one operator with VAT number DE123456789

### Requirement: Modelo 349 flags incomes it cannot classify
The system SHALL list for review every non-subject income in the quarter that has no client country, or an EU country other than Spain with no VAT number or a VAT number whose prefix does not match the country, with the income's identity, invoice number, issue date, client name and the reason, and SHALL NOT include it in any operator.

#### Scenario: Missing country
- **WHEN** a non-subject income has no client country
- **THEN** it is listed for review with the reason missing country and is not in any operator

#### Scenario: Missing VAT number
- **WHEN** a non-subject income has client country DE and no VAT number
- **THEN** it is listed for review with the reason missing VAT number

#### Scenario: Prefix mismatch
- **WHEN** a non-subject income has client country DE and VAT number FR12345678901
- **THEN** it is listed for review with the reason VAT prefix mismatch

#### Scenario: Review does not change totals
- **WHEN** the quarter has one qualifying income with base 800.00 and one income flagged for review with base 200.00
- **THEN** the total base is 800.00

### Requirement: Modelo 349 flags operators whose total is not positive
The system SHALL flag for review an operator whose summed base is zero or negative, because AEAT takes such a correction as a rectification and not as an operation, and SHALL still show the operator with its summed base.

#### Scenario: Credit note cancels the invoice
- **WHEN** a client has an income with base 1000.00 and a credit note of -1000.00 in the same quarter
- **THEN** the operator is shown with base 0.00 and flagged as having a non-positive total

#### Scenario: Credit note smaller than the invoice
- **WHEN** a client has an income with base 1000.00 and a credit note of -300.00 in the same quarter
- **THEN** the operator is shown with base 700.00 and is not flagged

### Requirement: Modelo 349 uses calendar quarters and one entity
The system SHALL attribute an income to the calendar quarter of its issue date and a gasto to the calendar quarter of its expense date, and SHALL consider only entries of the requested entity.

#### Scenario: Quarter boundaries
- **WHEN** a qualifying income is issued on 31 March and another on 1 April
- **THEN** the first appears only in Q1 and the second only in Q2

#### Scenario: Quarter boundaries for gastos
- **WHEN** a qualifying gasto is dated 30 June and another 1 July
- **THEN** the first appears only in Q2 and the second only in Q3

#### Scenario: Other entities excluded
- **WHEN** another entity of the same or a different user has qualifying incomes or gastos in the quarter
- **THEN** none of them appears in the report

#### Scenario: Entity not owned
- **WHEN** a user requests the Modelo 349 of an entity owned by someone else
- **THEN** the system responds 404, the same as for an entity that does not exist

#### Scenario: Invalid quarter
- **WHEN** the requested quarter is outside 1 to 4
- **THEN** the system responds 422

### Requirement: Modelo 349 stays consistent with Modelo 303
The system SHALL ensure that the key S total base of Modelo 349 for a quarter never exceeds the non-subject operations total reported in that quarter's Modelo 303, that the key I total base never exceeds the reverse-charge gastos figure of the same Modelo 303, and SHALL leave every Modelo 303 and Modelo 390 figure unchanged.

#### Scenario: All non-subject incomes are EU services
- **WHEN** every non-subject income in the quarter qualifies for Modelo 349
- **THEN** the key S total base equals the Modelo 303 non-subject operations figure

#### Scenario: Some non-subject incomes are outside the EU
- **WHEN** the quarter also has a non-subject income to a US client
- **THEN** the key S total base is lower than the Modelo 303 non-subject operations figure by that income's base

#### Scenario: All reverse-charge gastos are EU services
- **WHEN** every reverse-charge gasto in the quarter qualifies for Modelo 349
- **THEN** the key I total base equals the Modelo 303 reverse-charge gastos figure

#### Scenario: Some reverse-charge gastos are from outside the EU
- **WHEN** the quarter also has a reverse-charge gasto from a US provider
- **THEN** the key I total base is lower than the Modelo 303 reverse-charge gastos figure by that gasto's base

### Requirement: Only reverse-charge gastos from EU providers qualify for key I
The system SHALL treat a gasto as qualifying for key I only when its operation type is reverse charge, its provider country is an EU member state other than Spain, and it has a provider VAT number whose prefix matches that country. It SHALL treat every qualifying gasto as a purchase of services.

#### Scenario: Taxable gasto excluded
- **WHEN** a gasto from a German provider is taxable at 21 %
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Exempt gasto excluded
- **WHEN** a gasto from a German provider is exempt
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Spanish provider excluded
- **WHEN** a reverse-charge gasto has provider country ES
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Non-EU provider excluded
- **WHEN** a reverse-charge gasto has a provider country outside the EU, such as US, GB or CH
- **THEN** it is not in the report and is not flagged for review

#### Scenario: Greek VAT prefix
- **WHEN** a reverse-charge gasto has provider country GR and VAT number EL123456789
- **THEN** it qualifies

#### Scenario: Prefix and separators normalised
- **WHEN** one gasto has VAT number "ie 638 8047V" and another "IE6388047V", both with provider country IE
- **THEN** both count towards one key I operator with VAT number IE6388047V

### Requirement: Modelo 349 flags gastos it cannot classify
The system SHALL list for review every reverse-charge gasto in the quarter that has no provider country, or an EU country other than Spain with no VAT number or a VAT number whose prefix does not match the country, with its source (gasto), identity, invoice number if any, date, provider name and the reason, and SHALL NOT include it in any operator or total.

#### Scenario: Missing country
- **WHEN** a reverse-charge gasto has no provider country
- **THEN** it is listed for review with the reason missing country and is not in any operator

#### Scenario: Missing VAT number
- **WHEN** a reverse-charge gasto has provider country IE and no VAT number
- **THEN** it is listed for review with the reason missing VAT number

#### Scenario: Prefix mismatch
- **WHEN** a reverse-charge gasto has provider country IE and VAT number DE123456789
- **THEN** it is listed for review with the reason VAT prefix mismatch

#### Scenario: Gasto without an invoice number
- **WHEN** a flagged gasto has no invoice number
- **THEN** it is still listed, with no invoice number

#### Scenario: Incomes and gastos in one list
- **WHEN** the quarter has one non-subject income and one reverse-charge gasto that both need review
- **THEN** the review list has two items, each saying whether it is an income or a gasto, ordered by date

#### Scenario: Review does not change totals
- **WHEN** the quarter has one qualifying gasto with base 400.00 and one gasto flagged for review with base 90.00
- **THEN** the key I total base is 400.00

#### Scenario: Credit note from the provider
- **WHEN** a provider has a gasto with base 1000.00 and a credit note of -1000.00 in the same quarter
- **THEN** the key I operator is shown with base 0.00 and flagged as having a non-positive total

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
