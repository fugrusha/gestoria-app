# Spec Delta

## ADDED Requirements

### Requirement: Incomes carry a currency, euro by default
The system SHALL record a currency on each income, EUR when none is given, and SHALL accept EUR or USD, rejecting any other value with 422. An income in EUR SHALL have no original amount, exchange rate, rate date or rate source, and SHALL be handled exactly as an income was before currencies existed.

#### Scenario: Default is euro
- **WHEN** an income is created with a base amount and no currency
- **THEN** it is stored and returned with currency EUR and null original amount, rate, rate date and rate source

#### Scenario: Existing incomes keep working
- **WHEN** incomes stored before currencies existed are read
- **THEN** each is returned with currency EUR, null original amount, rate, rate date and source, and all its amounts unchanged

#### Scenario: Unsupported currency
- **WHEN** an income is created or patched with currency GBP, "usd" or "EURO"
- **THEN** the system responds 422 and stores nothing

#### Scenario: Euro income with foreign fields
- **WHEN** an income in EUR is created with an original amount, a rate, a rate date or a rate source
- **THEN** the system responds 422 and stores nothing

### Requirement: A foreign-currency income stores its original amount and rate
The system SHALL require, for an income in a foreign currency, an original amount above zero with at most two decimals, an exchange rate above zero given as units of the currency per 1 EUR with at most eight decimals and stored exactly as given, a rate date, and a rate source of `ecb` or `manual`, and SHALL return them on read.

#### Scenario: Foreign income created
- **WHEN** an income is created with currency USD, original amount 1000.00, rate 1.0840, rate date 2026-11-14 and source ecb
- **THEN** it is stored and returned with those values, the rate as the string "1.0840"

#### Scenario: Missing piece
- **WHEN** an income in USD is created without an original amount, a rate, a rate date or a source
- **THEN** the system responds 422 and stores nothing

#### Scenario: Rate not above zero
- **WHEN** an income in USD is created with rate 0 or a negative rate
- **THEN** the system responds 422 and stores nothing

#### Scenario: Too many decimals
- **WHEN** an income in USD is created with an original amount of three decimals or a rate of nine decimals
- **THEN** the system responds 422 and stores nothing

#### Scenario: Manual rate
- **WHEN** an income in USD is created with source manual and a rate typed by the user
- **THEN** it is stored with source manual, and nothing checks the rate against the ECB's

#### Scenario: Rate date is not tied to the issue date
- **WHEN** an income issued on 2026-11-16 is created with rate date 2026-11-13
- **THEN** it is stored with both dates as given

### Requirement: The euro base of a foreign-currency income is derived
The system SHALL set the base amount of an income in a foreign currency to its original amount divided by its exchange rate, rounded once to the cent, half up, and SHALL reject a base amount sent with a foreign currency. IVA, IRPF withholding and total SHALL be computed in euros from that base as for any income.

#### Scenario: Base derived on create
- **WHEN** an income is created with currency USD, original amount 1000.00 and rate 1.0840
- **THEN** its base amount is 922.51 and its IVA amount at 21 % is 193.73

#### Scenario: Base sent with a foreign currency
- **WHEN** an income in USD is created with a base amount as well
- **THEN** the system responds 422 and stores nothing

#### Scenario: Euro income still needs a base amount
- **WHEN** an income in EUR is created without a base amount
- **THEN** the system responds 422 and stores nothing

#### Scenario: Withholding and total in euros
- **WHEN** an income in USD with base 922.51 after conversion has IRPF withholding rate 15
- **THEN** its withholding amount is 138.38 and its total is the euro base plus IVA minus the withholding

#### Scenario: Non-taxable foreign income
- **WHEN** an income in USD has operation type non-subject
- **THEN** its IVA amount is 0.00 and its base amount is still the converted euro figure

### Requirement: A patch of a foreign-currency income is judged on the merged values
The system SHALL, on a patch, check the currency rules against the values the income would have afterwards and SHALL recompute the base amount whenever the patch changes the currency, original amount or rate of a foreign-currency income, using the stored value of whichever of them the patch leaves out. Nothing else in a patch SHALL change the base amount.

#### Scenario: New original amount
- **WHEN** an income stored with USD, rate 1.0840 and base 922.51 is patched with original amount 2000.00 only
- **THEN** its base amount becomes 1845.02 and its rate and rate date are unchanged

#### Scenario: New rate
- **WHEN** the same income is patched with rate 1.1000 only
- **THEN** its base amount becomes 909.09 and its original amount is unchanged

#### Scenario: Unrelated change
- **WHEN** a foreign-currency income is patched with a new description only
- **THEN** its base amount, original amount and rate are unchanged

#### Scenario: Base amount patched on a foreign income
- **WHEN** an income in USD is patched with a base amount
- **THEN** the system responds 422 and the stored income is unchanged

#### Scenario: Euro income to foreign
- **WHEN** an income in EUR is patched with currency USD and no original amount, rate, rate date or source
- **THEN** the system responds 422 and the stored income is unchanged

#### Scenario: Euro income to foreign with everything
- **WHEN** an income in EUR is patched with currency USD, an original amount, a rate, a rate date and a source
- **THEN** its base amount is derived from them

#### Scenario: Foreign income back to euro
- **WHEN** an income in USD is patched with currency EUR
- **THEN** its original amount, rate, rate date and rate source are cleared and its base amount keeps the converted value, unless the patch also sends a base amount

### Requirement: Foreign-currency incomes feed every report in euros
The system SHALL count a foreign-currency income in Modelo 130, 303, 349 and 390, the libro registro export and the entity summary by its euro base amount, with no figure that depends on the currency, original amount or rate.

#### Scenario: Modelo 130 and 303
- **WHEN** an income in USD has a converted base of 922.51 and another income in EUR has a base of 77.49 in the same quarter
- **THEN** the quarter's ingresos computables are 1000.00 and the 303's devengado base is built from the same two euro figures

#### Scenario: Modelo 349
- **WHEN** a non-subject income in USD to a client in an EU country is placed on the 349
- **THEN** its base in the 349 is the euro base amount

#### Scenario: Libro registro
- **WHEN** the libro registro file is built for a quarter that has an income in USD
- **THEN** its row carries the euro base amount, and the file has no currency or rate column

#### Scenario: Later lookups change nothing
- **WHEN** an income in USD is stored and a different rate is later looked up for the same date
- **THEN** the stored income, and every report built from it, is unchanged
