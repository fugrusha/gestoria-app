# Spec Delta

## MODIFIED Requirements

### Requirement: Gastos can be created
The system SHALL let the user create a gasto with category, provider name, optional provider tax id and description, date, currency, a euro base or a complete foreign-currency amount and rate snapshot, IVA rate, deductible percentage and operation type, and SHALL show the stored result in the list.

#### Scenario: Create with required fields
- **WHEN** the user fills category, provider, date and euro base amount and submits
- **THEN** the gasto is created in EUR with the backend's defaults for IVA rate, deductible percentage and operation type, and appears in the list with computed amounts

#### Scenario: Create with all fields
- **WHEN** the user also sets IVA rate 10, deductible percentage 50 and operation type taxable
- **THEN** the created gasto is stored with those values and the list shows the backend's computed amounts

#### Scenario: Missing required input
- **WHEN** the user submits without a category, provider, date or the amount fields required for the selected currency
- **THEN** the form is not submitted and indicates which fields are missing

#### Scenario: Backend rejects the data
- **WHEN** the backend responds 422 to a create or update
- **THEN** the form stays open with the user's input intact and the rejection is shown

### Requirement: A copied gasto starts with the source's values, today's date and no invoice number
The system SHALL prefill a copied gasto with the source's provider name, tax id and country, invoice type, description, category, euro base or foreign currency and original amount, IVA rate, deductible percentage and operation type. The date SHALL be today's local date and the provider invoice number SHALL be empty. A foreign copy SHALL obtain a fresh rate rather than copying the old rate, its date or converted base.

#### Scenario: Values copied
- **WHEN** the user copies a gasto from provider Telefónica with base 60.00, IVA 21 %, category 629 and invoice type F1
- **THEN** the form shows those values and the same provider details and description

#### Scenario: Today's date
- **WHEN** the user copies a gasto dated in an earlier quarter
- **THEN** the date is today's date in the user's time zone

#### Scenario: Invoice number blank
- **WHEN** the user copies a gasto whose provider invoice number is "FT-2026-114"
- **THEN** the invoice number field is empty and the copy can be saved without it

#### Scenario: Partly deductible source
- **WHEN** the user copies a gasto with a deductible percentage of 50
- **THEN** the copy shows 50 and its IVA soportado is computed by the backend as for any gasto

#### Scenario: USD source
- **WHEN** the user copies a USD gasto with original amount 1000.00 and rate 1.0840
- **THEN** the copy shows USD and original amount 1000.00, requests a rate for today's date and does not reuse the source's rate or converted base

#### Scenario: Manual source does not make the copy manual
- **WHEN** the source of a USD copy had a manually entered rate
- **THEN** the copy requests an ECB rate for its new date and has source ecb unless the user types a new rate

## ADDED Requirements

### Requirement: A gasto can be entered in USD
The system SHALL offer EUR and USD on create and edit, defaulting to EUR. For USD it SHALL replace the editable euro base with an original pre-tax base in USD, an exchange rate, rate date, read-only source and read-only euro base. It SHALL send a complete currency snapshot and no base amount for USD, and a base amount for EUR. Lists SHALL continue to show euro amounts.

#### Scenario: Euro form unchanged
- **WHEN** a new gasto form opens
- **THEN** currency is EUR, the euro base field is shown and the foreign-currency fields are hidden

#### Scenario: USD fields and units
- **WHEN** the user chooses USD
- **THEN** the original amount is labelled as the base before tax in USD, the rate direction is shown as USD per 1 EUR, and the converted base is explicitly labelled EUR

#### Scenario: Save USD
- **WHEN** a USD gasto with original amount 1000.00 and rate 1.0840 is saved
- **THEN** the request sends those values as decimal strings with currency USD, observation date and source, sends no base amount, and the list shows the saved euro figures

#### Scenario: Missing or invalid original base
- **WHEN** a USD form has an empty, zero, negative or malformed original amount, or one with more than two decimals
- **THEN** the form indicates the error and submits nothing

#### Scenario: Switch an existing USD gasto to EUR
- **WHEN** the user chooses EUR on an existing USD gasto, supplies a valid euro base and saves
- **THEN** the request explicitly sends currency EUR and that base, without non-null foreign-currency fields

#### Scenario: Currency does not decide tax treatment
- **WHEN** the user changes between EUR and USD
- **THEN** the provider country, IVA operation type, IVA rate and deductible percentage are not automatically replaced

### Requirement: The gasto rate can be looked up and overridden
For a new USD gasto the system SHALL look up the rate for an editable rate date that follows the expense date until edited. It SHALL show the observation date, including previous-working-day fallback. A typed rate SHALL have source manual and SHALL NOT be overwritten by lookups. A USD expense opened for editing SHALL retain its snapshot until the user changes currency, rate or rate date.

#### Scenario: Initial lookup
- **WHEN** the user chooses USD with an expense date selected and has not typed a rate or rate date
- **THEN** the rate date follows the expense date and the ECB lookup fills the rate and source

#### Scenario: Expense date follows until overridden
- **WHEN** the user changes the expense date on a new USD gasto
- **THEN** the rate date follows unless the rate date itself was edited, and a new lookup runs only if the resulting lookup date changes and the rate has not been entered manually

#### Scenario: Separate rate date
- **WHEN** the user sets a separate rate date and later changes the expense date
- **THEN** the rate date stays as entered

#### Scenario: Observation differs from requested date
- **WHEN** the lookup for a Saturday returns Friday's rate
- **THEN** the form explains the fallback and sends Friday as the stored exchange rate date

#### Scenario: Stored snapshot
- **WHEN** a stored USD gasto is opened for editing, or its description or expense date alone is changed
- **THEN** its stored rate, observation date and source stay unchanged and no ECB lookup runs

#### Scenario: Stored ECB rate explicitly refreshed
- **WHEN** the user changes the rate date of a stored USD gasto whose rate has not been manually entered
- **THEN** the form looks up the rate for that date and uses the returned observation date

#### Scenario: Manual override and precision
- **WHEN** the user types rate 1,08475 or 1.08475
- **THEN** it is sent as "1.08475" with source manual, all significant digits are kept, and a later date change does not overwrite it

#### Scenario: Manual rate must be valid
- **WHEN** the typed rate is empty, zero, negative, malformed or has more than eight decimals
- **THEN** the form shows the field error and submits nothing

#### Scenario: Late lookup cannot overwrite a manual rate
- **WHEN** the user types a rate while an earlier lookup is pending
- **THEN** the eventual lookup answer does not replace the typed rate, source or manually chosen date

### Requirement: Lookup failures allow a manual rate on a gasto
The system SHALL distinguish no available rate from an unavailable lookup service, clear a superseded automatic rate while loading or after failure, and leave the rate editable. Saving a valid manual snapshot SHALL NOT require a successful ECB lookup.

#### Scenario: No rate
- **WHEN** the lookup answers 404
- **THEN** the form says no rate was found and asks for a manual rate

#### Scenario: Lookup unavailable
- **WHEN** the lookup fails with 502
- **THEN** the form says the rate could not be fetched and leaves the automatic rate empty

#### Scenario: Previous rate cannot linger
- **WHEN** the user changes a lookup date and the new request is pending or fails
- **THEN** the old automatic rate and its euro preview are not shown as valid for the new date

#### Scenario: Save after failure
- **WHEN** the user enters a valid manual rate and completes the form after a failed lookup
- **THEN** the gasto can be saved with source manual

#### Scenario: Retry by date change
- **WHEN** the user changes the rate date after a failed automatic lookup without typing a rate
- **THEN** the form attempts the lookup for the new date

### Requirement: A USD gasto previews the backend's euro base
The system SHALL display the backend conversion of the current original amount and rate, without arithmetic on money in the browser. It SHALL show no current preview while the inputs are invalid or the current conversion is pending or failed, and SHALL NOT use a stale conversion for display or validation.

#### Scenario: Exact preview
- **WHEN** the current amount is 1000.00 and rate is 1.0840 and the backend conversion answers
- **THEN** the euro base displays 922.51 using the selected locale

#### Scenario: Invalid or incomplete input
- **WHEN** the amount or rate is missing or invalid
- **THEN** no euro preview is shown and no conversion is requested

#### Scenario: Latest input only
- **WHEN** the amount or rate changes while an earlier conversion is pending
- **THEN** only the answer for the current inputs is displayed or used for amortization validation

#### Scenario: Conversion failure without amortization
- **WHEN** a preview fails but the USD snapshot is valid and no new asset is requested
- **THEN** no euro preview is shown and the form can still submit the snapshot for authoritative conversion on save

### Requirement: USD amortization is compared against the converted euro base
The system SHALL keep the existing asset eligibility rules for USD gastos and SHALL label annual amortization in EUR. It SHALL compare annual amortization with the current converted euro base, never with the USD amount. When creating an amortized USD gasto it SHALL block submission until a current conversion is available and the annual amount does not exceed it.

#### Scenario: Annual amount above converted cost
- **WHEN** an eligible amortized USD gasto has original amount 1000.00, converted base 922.51 and annual amortization 950.00 EUR
- **THEN** the form shows that amortization exceeds cost and submits nothing

#### Scenario: Annual amount within converted cost
- **WHEN** that gasto has annual amortization 300.00 EUR
- **THEN** the form sends the USD snapshot with annual amortization "300.00", not converted from USD

#### Scenario: Conversion not available
- **WHEN** an amortized USD gasto has a conversion pending, failed or invalidated by an input change
- **THEN** the form explains that the euro cost must be available to validate amortization and does not submit

#### Scenario: Existing linked asset
- **WHEN** a linked USD gasto is edited and the backend rejects a new rate because the resulting euro cost is below its annual amortization
- **THEN** the form keeps the input, shows the rejection and does not report a successful save

### Requirement: USD gasto guidance states the supported scope
For USD gastos the system SHALL state that conversion is for service invoice bases at the applicable devengo date, not the bank debit date; the invoice date is only a default. It SHALL show the source and user-review caveat, and explain that foreign taxes, goods/customs and payment exchange differences are not handled. Wording SHALL NOT present the existing reverse-charge figures as a complete self-assessment.

#### Scenario: ECB source guidance
- **WHEN** a USD gasto uses an ECB rate
- **THEN** the form identifies it as an ECB reference rate published for information purposes only and labels the figures as drafts to check

#### Scenario: Manual source guidance
- **WHEN** a rate is typed
- **THEN** the source says manual and the form states that the user is responsible for the chosen rate

#### Scenario: Service scope visible
- **WHEN** USD is selected
- **THEN** visible guidance distinguishes the original service base from tax and the payment amount, and states the unsupported foreign-tax, goods/customs and exchange-difference cases

### Requirement: USD gasto fields participate in unsaved changes and localization
The system SHALL count user changes to currency, original amount, rate and rate date as unsaved changes, but SHALL NOT count automatic lookup or preview results as user changes. All added labels, errors and guidance SHALL be available in Spanish and English, with locale-aware display and decimal strings in requests.

#### Scenario: User changes a USD field
- **WHEN** the user changes a currency field and attempts to leave without saving
- **THEN** the existing unsaved-changes confirmation is shown

#### Scenario: Untouched USD copy
- **WHEN** the user opens a USD copy and leaves after automatic lookup and conversion without changing anything
- **THEN** leaving does not require confirmation

#### Scenario: Spanish and English
- **WHEN** the form is used in either supported language
- **THEN** all new wording is translated, amounts and rates follow that locale for display, and requests keep dot-decimal strings
