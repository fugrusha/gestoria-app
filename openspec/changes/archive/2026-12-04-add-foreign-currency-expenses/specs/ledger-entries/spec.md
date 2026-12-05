# Spec Delta

## ADDED Requirements

### Requirement: Expenses carry a currency, euro by default
The system SHALL record EUR or USD on an expense, defaulting to EUR, and SHALL reject unsupported currencies with 422. A EUR expense SHALL have null original amount, exchange rate, rate date and rate source. Existing expenses and euro imports SHALL keep their euro amounts unchanged.

#### Scenario: Existing create request
- **WHEN** an expense is created with base amount 100.00 and no currency
- **THEN** it is returned with currency EUR, base amount 100.00 and null foreign-currency fields

#### Scenario: Existing rows and imported rows
- **WHEN** an expense predating currency support is read, or a euro expense is imported from a supported libro registro file
- **THEN** it has currency EUR and null foreign-currency fields, with the same base, IVA, deductible amounts and total as before

#### Scenario: Unsupported currency
- **WHEN** an expense is created or patched with currency GBP, "usd" or "EURO"
- **THEN** the system responds 422 and stores no change

#### Scenario: Foreign fields on a euro create
- **WHEN** an expense in EUR is created with a non-null original amount, exchange rate, rate date or rate source
- **THEN** the system responds 422 and stores nothing

### Requirement: A USD expense stores its original base and rate snapshot
The system SHALL require a USD expense to have an original pre-tax base above zero with at most two decimals, a positive rate in USD per 1 EUR with at most eight decimals, an observation date and a source of `ecb` or `manual`. It SHALL return the snapshot as stored, with amounts and rates as decimal strings and rates preserving every significant digit with at least four fractional digits.

#### Scenario: Snapshot round trip
- **WHEN** a USD expense is created with original amount 1000.00, rate 1.0840, rate date 2026-11-13 and source ecb
- **THEN** those values are returned, including exchange rate "1.0840", on create, single read and list

#### Scenario: Missing snapshot field
- **WHEN** a USD expense is created without any one of the original amount, rate, rate date or source
- **THEN** the system responds 422 and stores nothing

#### Scenario: Invalid snapshot
- **WHEN** a USD expense is created with a zero or negative original amount or rate, an original amount with three decimals, a rate with nine decimals or an unknown source
- **THEN** the system responds 422 and stores nothing

#### Scenario: Rate date differs from expense date
- **WHEN** an expense dated 2026-11-16 is saved with rate date 2026-11-13
- **THEN** both dates are kept as given and its reporting period follows the expense date

#### Scenario: Manual source is a label, not a verification
- **WHEN** a USD expense is saved with a manually entered rate and source manual
- **THEN** the rate is accepted without checking it against the ECB

### Requirement: The euro base of a USD expense is derived
The system SHALL derive a USD expense's euro base as its original base divided by its rate, rounded once to the cent, half up. It SHALL reject a supplied euro base for a USD expense and require a base for EUR. IVA, deductible amounts and total SHALL use the euro base and the existing expense rules. Currency SHALL NOT select the operation type or provider country.

#### Scenario: Converted base and taxable IVA
- **WHEN** a USD expense has original amount 1000.00, rate 1.0840, taxable operation type, IVA rate 21 and deductible percentage 50
- **THEN** its euro base is 922.51, IVA amount is 193.73, deductible base is 461.26, deductible IVA is 96.87 and total is 1116.24

#### Scenario: Foreign amount is the base, not the invoice total
- **WHEN** a USD expense has original amount 100.00, rate 1.0000 and taxable IVA at 21 %
- **THEN** the euro base is 100.00 and the euro total is 121.00, not a base reverse-calculated from a 100.00 total

#### Scenario: Reverse charge is kept independent
- **WHEN** a USD service expense is saved with operation type reverse_charge and provider country IE
- **THEN** its invoiced IVA is 0.00 and the country and operation type are kept as supplied

#### Scenario: No rate fetched on save
- **WHEN** a complete USD snapshot is saved while the ECB is unavailable
- **THEN** the expense can be stored without fetching or refreshing a rate

#### Scenario: Conflicting euro base
- **WHEN** a create or patch request supplies a base amount for an expense whose resulting currency is USD
- **THEN** it responds 422 and the expense is not changed

#### Scenario: Euro base required and not clearable
- **WHEN** a EUR expense is created without a base amount, or any expense is patched with an explicit null base amount or currency
- **THEN** the system responds 422 and stores no change

### Requirement: Expense currency patches are validated on merged values
The system SHALL validate a patch against the resulting expense, using stored values for omitted fields. A USD expense's base SHALL be recomputed when currency, original amount or rate is supplied, and SHALL otherwise remain unchanged. Switching to EUR SHALL clear the foreign fields and retain the converted base unless a new euro base is supplied. Invalid patches SHALL change nothing.

#### Scenario: Original amount only
- **WHEN** a USD expense with original amount 1000.00 and rate 1.0840 is patched with original amount 2000.00
- **THEN** its euro base becomes 1845.02 and its rate, rate date and source remain unchanged

#### Scenario: Rate only
- **WHEN** that expense with original amount 1000.00 is patched with rate 1.1000
- **THEN** its euro base becomes 909.09 and the original amount remains unchanged

#### Scenario: Description, date or provenance only
- **WHEN** a USD expense is patched only with a description, expense date, rate date or rate source
- **THEN** its original amount, numeric rate and euro base remain unchanged

#### Scenario: Clearing a required foreign field
- **WHEN** a USD expense is patched with a null original amount, rate, rate date or source without switching to EUR
- **THEN** the system responds 422 and its stored snapshot is unchanged

#### Scenario: Euro to USD
- **WHEN** a EUR expense is patched to USD with all four foreign fields and no base amount
- **THEN** its euro base is derived from the supplied original amount and rate

#### Scenario: Incomplete euro to USD
- **WHEN** a EUR expense is patched to USD without a complete snapshot
- **THEN** the system responds 422 and its currency and amounts are unchanged

#### Scenario: USD back to euro
- **WHEN** a USD expense with euro base 922.51 is patched with currency EUR only
- **THEN** its base stays 922.51 and all four foreign fields become null

#### Scenario: USD back to euro with a base
- **WHEN** that expense is patched with currency EUR and base amount 900.00
- **THEN** its base becomes 900.00 and all four foreign fields become null

#### Scenario: Foreign fields in a resulting euro expense
- **WHEN** a EUR expense is patched with a non-null foreign field, or a USD expense is switched to EUR while a non-null foreign field is supplied
- **THEN** the system responds 422 and the expense is unchanged

### Requirement: USD expenses feed reports and books in euros
The system SHALL use a USD expense's stored euro base and euro-derived amounts for Modelo 130, 303, 349 and 390 and libro registro export, applying their existing eligibility rules. Reports and books SHALL NOT refresh rates. Currency SHALL NOT change tenant isolation, report classification or the export's euro-only layout.

#### Scenario: Mixed-currency deductible expenses
- **WHEN** a fully deductible USD expense with converted base 90.91 and a fully deductible EUR expense with base 9.09 fall in the same quarter and neither has an asset
- **THEN** they contribute 100.00 to Modelo 130 gastos deducibles and to the libro registro's deductible expense total

#### Scenario: Taxable and reverse-charge figures
- **WHEN** taxable and reverse-charge USD expenses fall in a quarter
- **THEN** Modelo 303 and its Modelo 390 rollup use their euro figures under the same rules as equivalent EUR expenses, without adding new reverse-charge self-assessment calculations

#### Scenario: EU service acquisition
- **WHEN** a reverse-charge USD service expense from Ireland with a matching Irish VAT number qualifies for Modelo 349
- **THEN** it is reported under key I using its euro base

#### Scenario: Non-EU service acquisition
- **WHEN** a reverse-charge USD service expense has provider country US
- **THEN** it is not included in Modelo 349 solely because its currency is USD

#### Scenario: Export remains euro-only
- **WHEN** a placeable USD expense is exported to libro registro
- **THEN** its row uses euro amounts and no currency or exchange-rate column is added

#### Scenario: Later lookup cannot revalue a saved expense
- **WHEN** a rate is subsequently looked up or another user populates the shared rate cache
- **THEN** a previously saved expense and every report built from it remain unchanged

#### Scenario: Tenant boundaries
- **WHEN** a user reads or patches a USD expense under another user's entity, or through an entity path it does not belong to
- **THEN** the system responds 404 and the expense snapshot is unchanged
