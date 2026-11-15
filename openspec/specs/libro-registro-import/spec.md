# libro-registro-import Specification

## Purpose

Reads a libro registro workbook in AEAT's layout, as ContaSimple exports it, into an entity's incomes and gastos for a migration, says beforehand what it would add and what blocks it, and reconciles the resulting ledger against the file's own totals. The result is a draft ledger for the user to check against what was already filed, not a filing.

## Requirements

### Requirement: Access follows entity ownership
The system SHALL serve the import only under `/entities/{entity_id}/libro-registro/import` for an entity owned by the current user, and SHALL answer 404 for any other entity, whether or not it exists.

#### Scenario: Own entity
- **WHEN** an authenticated user uploads a file to an entity they own
- **THEN** the file is processed

#### Scenario: Another user's entity
- **WHEN** an authenticated user uploads a file to an entity owned by someone else
- **THEN** the response is 404, the same as for an entity that does not exist, and nothing is read or saved

#### Scenario: Not signed in
- **WHEN** the request carries no valid token
- **THEN** the response is 401

### Requirement: The upload must be a libro registro workbook within the size limit
The system SHALL accept an `.xlsx` upload of at most 4 MB that has the sheets `EXPEDIDAS_INGRESOS` and `RECIBIDAS_GASTOS` with AEAT's two header rows, SHALL ignore any other sheet, and SHALL answer 413 for a larger file and 422 for anything else.

#### Scenario: Too large
- **WHEN** the uploaded file is over 4 MB
- **THEN** the response is 413 and nothing is read

#### Scenario: Not a workbook
- **WHEN** the upload is not a readable `.xlsx`, or lacks one of the two sheets, or its headers are not AEAT's
- **THEN** the response is 422 with the reason, and nothing is saved

#### Scenario: Extra sheet
- **WHEN** the workbook also has a `BIENES-INVERSION` sheet
- **THEN** that sheet is ignored and its rows are neither imported nor reported

#### Scenario: Header only
- **WHEN** both sheets hold only their header rows
- **THEN** the report shows zero rows and nothing is saved

### Requirement: A dry run reports and saves nothing
The system SHALL, when the request has `dry_run=true`, return the full report and SHALL NOT create, change or delete any row. With `dry_run=false` it SHALL compute the same report and, when it holds no error, save the new rows.

#### Scenario: Dry run
- **WHEN** a valid file is uploaded with `dry_run=true`
- **THEN** the report is returned with `saved` false and the ledger is unchanged

#### Scenario: Real run
- **WHEN** the same file is uploaded with `dry_run=false` and the report holds no error
- **THEN** the new rows are saved and the report is returned with `saved` true

#### Scenario: The report is recomputed
- **WHEN** the ledger changed between a dry run and the real run
- **THEN** what is saved is what the real run's own report says, not the earlier preview

### Requirement: Any error blocks the whole file
The system SHALL save nothing, and SHALL answer a real run with 409 and the report, while the report holds at least one error; a dry run SHALL still answer 200 with the errors listed.

#### Scenario: One bad row
- **WHEN** one gasto has an impossible date and 55 other rows are valid
- **THEN** none of the 56 is saved, a real run answers 409, and the report lists that row

#### Scenario: Only warnings
- **WHEN** the report holds warnings and no error
- **THEN** the real run saves the new rows and returns the warnings in its report

### Requirement: Unreadable values are listed as errors
The system SHALL list as an error, with its sheet, row, kind, number or name and a reason, a row whose date is missing or not real (`date_invalid`), whose amount is not a number (`amount_invalid`), whose concept, calificación, clave or NIF type is outside AEAT's lists (`code_unknown`), whose recargo de equivalencia or cash-criterion value the app cannot hold (`unsupported_column`), or with a field over the ledger's column limit (`field_too_long`).

#### Scenario: Unsupported column
- **WHEN** a row carries a recargo de equivalencia type or a cash-criterion payment
- **THEN** it is listed with `unsupported_column` rather than the column being dropped

#### Scenario: Impossible date
- **WHEN** a gasto's Fecha Expedición is not a real date
- **THEN** it is listed with `date_invalid`

### Requirement: Contradictory rows are listed as errors
The system SHALL list as an error an income with no invoice number (`invoice_number_missing`) or whose number appears twice in the file (`invoice_number_duplicate`), a row whose country and tax id break the app's EU-prefix rule (`tax_id_country_mismatch`), and a partly deductible gasto whose IVA and base ratios disagree (`deductible_inconsistent`).

#### Scenario: Income without number
- **WHEN** an income row has no `Número`
- **THEN** it is listed with `invoice_number_missing`

#### Scenario: Same number twice in the file
- **WHEN** two income rows carry the number 260001
- **THEN** both are listed with `invoice_number_duplicate`

#### Scenario: Prefix mismatch
- **WHEN** a row has country EE and a tax id starting with LV
- **THEN** it is listed with `tax_id_country_mismatch`

#### Scenario: Inconsistent deduction
- **WHEN** a gasto's deductible base is 50 % of its base but its deductible cuota is 100 % of its cuota
- **THEN** it is listed with `deductible_inconsistent`

### Requirement: Warnings are imported with a stated default
The system SHALL import a row that has a warning, with the default that warning describes, and SHALL list each warning with its sheet, row and reason; a warning never blocks the file.

#### Scenario: Only a warning
- **WHEN** a row has a warning and no error
- **THEN** it is imported with the stated default and listed with its reason

### Requirement: The warning reasons are fixed
The system SHALL use exactly these warning reasons: `account_defaulted`, `operation_type_assumed`, `cuota_differs`, `deductible_rounded`, `name_truncated`, `tax_id_not_vat`, `period_differs` and `entity_nif_differs`.

#### Scenario: Name and tax id
- **WHEN** a provider name has exactly 40 characters, or a non-EU tax id is not a VAT number
- **THEN** the row is listed with `name_truncated` or `tax_id_not_vat`

#### Scenario: Period
- **WHEN** a row's Periodo is 2T but its date is in the first quarter
- **THEN** it is listed with `period_differs`

#### Scenario: Exempt income
- **WHEN** an income row is exempt, a cause the app does not store
- **THEN** it is imported as exempt and listed with `operation_type_assumed`

#### Scenario: Cuota by a cent
- **WHEN** a gasto has base 140.50, rate 21 % and a file cuota of 29.50, where the app computes 29.51
- **THEN** it is imported with base 140.50 and rate 21 %, and listed with `cuota_differs`

#### Scenario: Entity NIF
- **WHEN** the uploaded file's name carries a NIF different from the entity's
- **THEN** the report holds `entity_nif_differs` and the import is not blocked

#### Scenario: Unflagged zero rate
- **WHEN** a simplified (F2) gasto has rate 0 and no reverse-charge flag
- **THEN** it is imported as non-subject and listed with `operation_type_assumed`; a full (F1) one is imported as taxable at 0 % with the same warning

### Requirement: Each income row becomes one income
The system SHALL create one income from each new income row: the issue date from Fecha Expedición, the invoice number from `Número` (the serie is ignored), the client's name, tax id and country from the row, the base, the IVA rate, the operation type from the calificación (`S1` taxable, `S2` reverse charge, `N2` non subject) and the IRPF withholding rate from the retention column, which SHALL be 0 when that column is empty.

#### Scenario: EU business client
- **WHEN** a row has NIF type 02, country EE, identification EE102283929, calificación N2 and base 4800
- **THEN** the income has client country EE, that tax id, operation type non subject, base 4800.00, IVA rate 0 and a withholding rate of 0

#### Scenario: No retention
- **WHEN** the retention columns are empty
- **THEN** the income's withholding rate is 0, not the app's default

#### Scenario: Fields the file does not carry
- **WHEN** an income is imported
- **THEN** its address, description and notes are empty, it is not marked as issued, and its category is the default income account

### Requirement: Each gasto row becomes one gasto
The system SHALL create one gasto from each new gasto row: the date from Fecha Expedición, the provider's name, tax id and country, the invoice number from the combined serie-number, the invoice type F1 or F2, the base, the rate, the operation type (`reverse_charge` when Inversión del Sujeto Pasivo is `S`, `taxable` when the rate is above 0) and a deductible percentage of 100 when Gasto deducible is not empty and 0 when it is empty or 0.

#### Scenario: Reverse charge
- **WHEN** a row has Inversión del Sujeto Pasivo `S`, rate 0 and a US provider
- **THEN** the gasto is reverse charge with provider country US

#### Scenario: Not deductible
- **WHEN** Gasto deducible is empty
- **THEN** the gasto's deductible percentage is 0

#### Scenario: Name already cut
- **WHEN** a provider name was cut to 40 characters in the file
- **THEN** it is imported as written and listed with `name_truncated`

### Requirement: The category is one fixed account per concept
The system SHALL give each imported income and gasto the single ContaSimple account that stands for its AEAT concept, chosen so that exporting that account yields the same concept again, and SHALL list `account_defaulted` where the concept has more than one possible account.

#### Scenario: Ambiguous concept
- **WHEN** a gasto has concept G22
- **THEN** it is imported with the one account chosen for G22 and listed with `account_defaulted`

#### Scenario: Round trip
- **WHEN** the account chosen for a concept is exported
- **THEN** the concept written is that same concept

### Requirement: Amortization rows are gastos, not assets
The system SHALL import a gasto row in an amortization concept (`GY8` and the AEAT concepts G27 to G33 and G38) as a non-subject gasto in one of the amortization accounts 680 to 682, and SHALL NOT create an asset from any row.

#### Scenario: Amortization row
- **WHEN** a gasto row has concept GY8 and invoice type SF
- **THEN** a non-subject gasto in an amortization account is created and no asset is

#### Scenario: Bienes sheet
- **WHEN** the bienes sheet has rows
- **THEN** no asset is created and the sheet is not mentioned in the report

### Requirement: Rows already in the ledger are skipped
The system SHALL skip a row that is already in the entity: an income with the same invoice number, a gasto with the same date, tax id (compared without spaces, dots and hyphens, in upper case), invoice number and base, counted as a multiset so that `max(0, k - m)` rows are imported when the file holds `k` and the ledger `m`. It SHALL NOT change or delete any existing row.

#### Scenario: Re-upload of the same file
- **WHEN** the file is uploaded again after a real run
- **THEN** every row is reported as already present and nothing new is saved

#### Scenario: Longer file
- **WHEN** a file with the first 61 rows plus 19 new ones is uploaded after the first 61 were imported
- **THEN** 19 rows are new, 61 are already present, and only the 19 are saved

#### Scenario: Two identical gastos
- **WHEN** the file holds the same gasto twice and the ledger holds it once
- **THEN** one is imported and one is counted as already present

#### Scenario: Existing income differs
- **WHEN** an income with the same number exists with a different base
- **THEN** it is counted as different and listed, and the existing row is left as it is

### Requirement: Imported rows point at a matching contact
The system SHALL set `contact_id` of an imported income or gasto to the entity's contact with the same normalised tax id when exactly one exists, and SHALL NOT create or change a contact; the row keeps its own copied name, tax id and country.

#### Scenario: Matching contact
- **WHEN** the entity has a contact with tax id EE102283929 and an imported income has the same
- **THEN** the income points at that contact and keeps its own client values

#### Scenario: No contact
- **WHEN** no contact has the row's tax id
- **THEN** the row has no contact and no contact is created

### Requirement: The report reconciles the resulting ledger with the file
The system SHALL return, for each year and quarter present in the file, the file's own Ingreso Computable and Gasto Deducible year to date next to the Modelo 130 figures of the ledger as it would be after saving, and the file's base and cuota by IVA rate (repercutido and soportado) of that quarter next to the Modelo 303's, and SHALL list the rows that explain each difference.

#### Scenario: Matching figures
- **WHEN** the resulting ledger gives the same figures as the file
- **THEN** the reconciliation of that quarter has no difference

#### Scenario: Cent differences
- **WHEN** seven rows have a cuota one cent below the app's
- **THEN** the 303's soportado cuota differs by seven cents and those seven rows are listed against it

#### Scenario: Skipped row
- **WHEN** a row was skipped as already present but differs
- **THEN** the difference appears in the figures and the row is listed

#### Scenario: Dry run leaves no trace
- **WHEN** the figures are computed in a dry run
- **THEN** the ledger is unchanged afterwards

### Requirement: The save is atomic and counted
The system SHALL save all new rows of a real run in one transaction or none of them, and SHALL return the number of rows read, new, already present and different, per sheet.

#### Scenario: Counts
- **WHEN** a file of 9 incomes and 47 gastos is imported into an empty entity
- **THEN** the report says 9 and 47 read, 9 and 47 new, 0 already present, 0 different, and the ledger holds 56 rows

#### Scenario: Failure while saving
- **WHEN** saving fails halfway
- **THEN** none of the rows is in the ledger and the response is an error
