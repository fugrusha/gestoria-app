# libro-registro-export Specification

## Purpose

Produces the entity's unified libro registro (IRPF and IVA, AEAT type `T`) for a year to date as the Excel file that AEAT's Pre303, Pre130 and Renta WEB import, derived entirely from the ledgers, and says beforehand what cannot be placed. The file is a draft input to AEAT's import, not a filing.

## Requirements

### Requirement: Access follows entity ownership
The system SHALL serve the libro registro preview and file only under `/entities/{entity_id}/libro-registro` for an entity owned by the current user, and SHALL answer 404 for any other entity, whether or not it exists.

#### Scenario: Own entity
- **WHEN** an authenticated user requests the preview of an entity they own
- **THEN** the preview is returned

#### Scenario: Another user's entity
- **WHEN** an authenticated user requests the preview or the file of an entity owned by someone else
- **THEN** the response is 404, the same as for an entity that does not exist

#### Scenario: Not signed in
- **WHEN** the request carries no valid token
- **THEN** the response is 401

### Requirement: The period is the year to date through a quarter
The system SHALL require a year and a quarter from 1 to 4 and SHALL include every ingreso and gasto of the entity dated from 1 January of that year through the last day of that quarter, and none dated outside it.

#### Scenario: Cumulative
- **WHEN** the file is requested for 2026 quarter 2
- **THEN** it holds the entries dated 1 January to 30 June 2026, with each row carrying its own quarter

#### Scenario: Later and earlier entries excluded
- **WHEN** the file is requested for 2026 quarter 2
- **THEN** an income dated 3 July 2026 and a gasto dated 31 December 2025 are not in it

#### Scenario: Invalid quarter
- **WHEN** the quarter is 0 or 5, or the year is missing
- **THEN** the response is 422

### Requirement: The preview states what the file would hold and what blocks it
The system SHALL return, for the period, the number of rows of each kind (ingresos, gastos, amortizaciones), the file's total of computable income and of deductible expense, the Modelo 130 figures for the same period, whether the file is ready, and the list of entries that cannot be placed.

#### Scenario: Nothing to review
- **WHEN** every entry of the period can be placed
- **THEN** the preview says the file is ready and the review list is empty

#### Scenario: Entries to review
- **WHEN** at least one entry cannot be placed
- **THEN** the preview says the file is not ready and lists each such entry once per reason with its kind, number or name, date and the reason

#### Scenario: Reconciliation figures
- **WHEN** the preview is returned
- **THEN** it carries the file's computable income and deductible expense next to the Modelo 130's ingresos computables and gastos deducibles for the same year and quarter, so a difference is visible

### Requirement: The file is refused while anything is unplaceable
The system SHALL answer a file request with 409 and the review list, and SHALL NOT produce a file, while any entry of the period or the entity itself cannot be placed.

#### Scenario: Blocked
- **WHEN** one gasto of the period has no provider country and the file is requested
- **THEN** the response is 409 and its body lists that gasto with its reason

#### Scenario: Ready
- **WHEN** nothing needs review
- **THEN** the response is 200 with an Excel workbook sent as an attachment

#### Scenario: Empty period
- **WHEN** the entity has no entries in the period
- **THEN** the file is produced with both sheets holding only their header rows, and the preview shows zero rows

### Requirement: The workbook has AEAT's two sheets and file name
The system SHALL produce an `.xlsx` whose sheets are named `EXPEDIDAS_INGRESOS` and `RECIBIDAS_GASTOS`, in AEAT's column order and with its two header rows, and SHALL name the download from the year, the entity's NIF, the book type `T` and a short name made of the entity's name with only letters and digits kept.

#### Scenario: Sheets
- **WHEN** a file is produced
- **THEN** it has exactly the two sheets above, the first for ingresos and the second for gastos, and no bienes sheet

#### Scenario: File name
- **WHEN** the entity is "Acme S.L." with NIF B12345678 and the year is 2026
- **THEN** the suggested file name is `2026B12345678TAcmeSL.xlsx`

#### Scenario: Size
- **WHEN** a file would exceed 4 MB
- **THEN** it is not produced and the response says the file is too large for AEAT's import

### Requirement: Values are written in AEAT's formats
The system SHALL write each amount as an exact two-decimal value taken from the stored decimals, each date as a calendar date in day/month/year form, each IVA type with two decimals, and SHALL write a signed amount with a leading minus.

#### Scenario: Exact amounts
- **WHEN** an income's base is 10375.80
- **THEN** the cell holds exactly 10375.80, with no floating-point residue

#### Scenario: Zero IVA type
- **WHEN** an operation has an IVA type of 0
- **THEN** the type and the cuota are written as 0.00, not left empty

#### Scenario: Negative amounts
- **WHEN** an amount is negative
- **THEN** it is written with a leading minus sign and two decimals

### Requirement: Each entry's quarter follows its date
The system SHALL give each row the year and quarter of its issue date (ingresos) or its date (gastos), and SHALL use the same quarter for the invoice's receipt date where the sheet has one.

#### Scenario: Income quarter
- **WHEN** an income is issued on 30 September 2026
- **THEN** its row has year 2026 and period 3T

#### Scenario: Gasto dates
- **WHEN** a gasto is dated 14 February 2026
- **THEN** its issue date, its receipt date and its period are 14/02/2026, 14/02/2026 and 1T, and its operation date is empty

### Requirement: Each ingreso is one row of the income sheet
The system SHALL write each income as one row with the entity's activity (code, type, IAE epigrafe), type F1, the concept for its account, the base as computable income, the issue date, the invoice number, the client's identification and name, clave 01, the base, the IVA type and cuota, the total, and the IRPF withholding rate and amount.

#### Scenario: Taxable domestic income
- **WHEN** a taxable income of 1000.00 at 21 % to a Spanish client with a 15 % withholding is exported
- **THEN** its row has computable income 1000.00, base 1000.00, type 21.00, cuota 210.00, total 1210.00 (base plus cuota; the withholding of 150.00 is on its own columns and is not subtracted), qualification S1 and the client's NIF

#### Scenario: Withholding columns
- **WHEN** an income has a withholding rate of 0
- **THEN** the withholding columns are empty

#### Scenario: Concept from the account
- **WHEN** an income is in account 705
- **THEN** its concept is I01

#### Scenario: Client name length
- **WHEN** a client name is longer than 40 characters
- **THEN** the file holds its first 40 characters and nothing else is changed

### Requirement: An income's qualification follows its operation type and client
The system SHALL qualify a taxable income S1, a reverse-charge income S2 with IVA type and cuota 0, and a non-subject income N2, and SHALL leave an exempt income unplaceable because its cause (article) is not recorded.

#### Scenario: EU business client
- **WHEN** a non-subject income has client country EE and VAT number EE102283929
- **THEN** its row is N2 with identification type 02, base equal to total, and the IVA type and cuota 0.00

#### Scenario: Client outside the EU
- **WHEN** a non-subject income has client country GB
- **THEN** its row is N2 with a foreign identification type (default 06), the country code GB and the client's identifier

#### Scenario: Exempt income
- **WHEN** an income is exempt
- **THEN** the income is on the review list with the reason that its exemption cause is not recorded

#### Scenario: Reverse charge income
- **WHEN** an income is reverse charge
- **THEN** its row is S2 with IVA type 0.00 and cuota 0.00

### Requirement: The other party is identified as AEAT requires
The system SHALL identify a Spanish party by its NIF with spaces, dots and hyphens removed, an EU party other than Spain by identification type 02 and its VAT number, and any other foreign party by a foreign identification type, its country code and its identifier, and SHALL NOT infer a missing country.

#### Scenario: Spanish provider
- **WHEN** a gasto's provider country is ES and its tax id is "B-72684988"
- **THEN** the row's identification is B72684988 with no foreign type

#### Scenario: EU provider
- **WHEN** a provider's country is IE and its VAT number is IE9740425P
- **THEN** its row has identification type 02 and identification IE9740425P

#### Scenario: Provider outside the EU
- **WHEN** a provider's country is US and its tax id is PMB 90375
- **THEN** its row has identification type 06, country US and identification PMB 90375

#### Scenario: Country missing
- **WHEN** a gasto has no provider country
- **THEN** it is unplaceable with the reason that the country is missing, and nothing is inferred from the tax id

#### Scenario: Malformed Spanish NIF
- **WHEN** a Spanish party's tax id, once cleaned, is not 9 letters or digits
- **THEN** the entry is unplaceable with the reason that the tax id is invalid

### Requirement: Each gasto is one row of the expense sheet
The system SHALL write each gasto as one row with the entity's activity, the gasto's invoice type, the concept for its account, the deductible base as the deductible expense, the dates, the provider's invoice number, the receipt number, the provider's identification and name, the operation key, the flags, the total, the base, the IVA type, the IVA cuota and the deductible cuota.

#### Scenario: Taxable gasto
- **WHEN** a taxable gasto of 80.00 at 21 % with 100 % deductibility is exported
- **THEN** its row has deductible expense 80.00, base 80.00, type 21.00, cuota 16.80, deductible cuota 16.80, total 96.80, clave 01 and both flags N

#### Scenario: Partly deductible gasto
- **WHEN** a gasto of 100.00 at 21 % is 50 % deductible
- **THEN** its deductible expense is 50.00, its cuota 21.00 and its deductible cuota 10.50

#### Scenario: Gasto with no IVA
- **WHEN** a gasto is exempt or non-subject
- **THEN** its IVA type, cuota and deductible cuota are 0.00 and its total equals its base

#### Scenario: Not deductible
- **WHEN** a gasto is 0 % deductible
- **THEN** its concept and deductible expense are empty

#### Scenario: Missing invoice number
- **WHEN** a gasto has no invoice number
- **THEN** the identification of the invoice is left empty and the gasto is not flagged

### Requirement: Services bought from abroad are booked by provider location
The system SHALL book a reverse-charge gasto from a provider in an EU state other than Spain as clave 09 with the reverse-charge flag N, and one from any other provider as clave 01 with the reverse-charge flag S, in both cases with total equal to base and IVA type and cuota 0.00.

#### Scenario: EU provider
- **WHEN** a reverse-charge gasto has provider country IE with a valid VAT number
- **THEN** its row has clave 09, reverse-charge flag N and identification type 02

#### Scenario: Provider outside the EU
- **WHEN** a reverse-charge gasto has provider country US
- **THEN** its row has clave 01, reverse-charge flag S and a foreign identification type

#### Scenario: EU provider without a matching VAT number
- **WHEN** a gasto for an EU provider other than Spain has a tax id that does not start with that country's VAT prefix
- **THEN** it is unplaceable with the reason that the VAT number does not match the country

### Requirement: The invoice of an asset is marked and not deducted twice
The system SHALL mark a gasto that an asset points at as an investment good and SHALL leave its concept and deductible expense empty, keeping its IVA columns as for any other gasto.

#### Scenario: Linked asset
- **WHEN** a gasto of 1200.00 at 21 % has an asset linked to it
- **THEN** its row has investment good S, no concept, no deductible expense, and base 1200.00 with deductible cuota 252.00

#### Scenario: Unlinked gasto
- **WHEN** a gasto has no asset
- **THEN** its investment good flag is N

### Requirement: Asset amortization goes out as expense rows
The system SHALL write, for each asset and each quarter of the year up to the requested one in which the asset's year-to-date amortization changed, one row in the expense sheet with the concept for depreciation of material fixed assets, the change as deductible expense, no provider, IVA type and cuotas 0.00, dated the last day of that quarter, so that the sum of the file's amortization rows equals the amortization Modelo 130 counts.

#### Scenario: Quarterly amounts
- **WHEN** an asset acquired on 15 February with a monthly method amortizes 100.00 through the first quarter and 250.00 through the second
- **THEN** a file through quarter 2 holds a row of 100.00 for 1T and a row of 150.00 for 2T

#### Scenario: No change
- **WHEN** an asset's year-to-date amortization is the same in a quarter as in the one before
- **THEN** that quarter has no row for the asset

#### Scenario: Sum equals Modelo 130
- **WHEN** a file is produced for a quarter
- **THEN** the sum of its amortization rows equals the amortization Modelo 130 reports for that quarter

### Requirement: Gastos are numbered correlatively
The system SHALL give the invoice rows of the year a receipt number from one correlative sequence ordered by date and then by creation, the amortization rows a second correlative sequence of their own, and SHALL NOT repeat or skip a number within a sequence.

#### Scenario: Order
- **WHEN** three gastos are dated 5 Jan, 5 Jan (created later) and 2 Feb
- **THEN** they are numbered 1, 2 and 3 in that order

#### Scenario: Backdated gasto
- **WHEN** a gasto is added dated before existing ones
- **THEN** the next file numbers the whole year again from 1 in date order

#### Scenario: Amortization rows
- **WHEN** a file holds amortization rows
- **THEN** they are numbered 1, 2, ... in date order in their own sequence, and the invoice rows keep theirs without gaps

### Requirement: Every account has a concept
The system SHALL map each ingreso account and each gasto account to one AEAT concept code, and a gasto in an amortization account SHALL be written with a depreciation concept.

#### Scenario: Complete tables
- **WHEN** the tables are checked against the lists of accounts
- **THEN** every account of each list has a concept, and every concept is one AEAT lists for that sheet

#### Scenario: Social security of the owner
- **WHEN** a gasto is in account 6422
- **THEN** its concept is G45

#### Scenario: Amortization account
- **WHEN** a gasto is in account 681
- **THEN** its concept is GY8

### Requirement: Entries that would break AEAT's rules are listed, not altered
The system SHALL list as unplaceable, and SHALL NOT alter or omit, any entry whose invoice number exceeds the sheet's length (20 characters for an income, 40 for a gasto), whose identifier exceeds 20 characters, whose provider has no tax id, whose simplified invoice (F2) carries deductible IVA or totals more than EUR 3,000, or whose income has no client tax id.

#### Scenario: Number too long
- **WHEN** an income's invoice number has 25 characters
- **THEN** it is unplaceable with the reason that the number is too long, and no truncated number is written

#### Scenario: Simplified gasto with IVA
- **WHEN** an F2 gasto has a deductible IVA of 4.20
- **THEN** it is unplaceable with the reason that a simplified invoice carries no deductible IVA

#### Scenario: Missing tax id
- **WHEN** a gasto has no provider tax id
- **THEN** it is unplaceable with the reason that the tax id is missing

#### Scenario: One entry, several reasons
- **WHEN** an entry has two problems
- **THEN** it appears once per reason

### Requirement: The entity must carry its activity
The system SHALL treat the entity as unplaceable, and SHALL block the file, when its activity code, activity type or IAE epigrafe is missing, or when the code is not one character, the type not two or the epigrafe not at most four.

#### Scenario: No activity code
- **WHEN** the entity's activity code is empty
- **THEN** the review list has an entity entry with the reason that the activity is missing, and the file is refused

#### Scenario: Epigrafe too long
- **WHEN** the entity's IAE epigrafe has 6 characters
- **THEN** the review list has an entity entry with the reason that it is not a valid epigrafe

#### Scenario: Complete activity
- **WHEN** the entity has code A, type 05 and epigrafe 763
- **THEN** every row carries A, 05 and 763

### Requirement: Exporting changes nothing
The system SHALL NOT create, change or delete any stored data when the preview or the file is requested, and SHALL NOT change any Modelo figure.

#### Scenario: Repeatable
- **WHEN** the same period is requested twice with no edits between
- **THEN** both files are identical in content

#### Scenario: Reports unchanged
- **WHEN** a file has been produced
- **THEN** the Modelo 130, 303, 349 and 390 for the period return the same figures as before
