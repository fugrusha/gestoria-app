# web-expense-ledger Specification

## Purpose

Lets a user keep the selected entity's Libro de Gastos from the browser: see its gastos, and add, correct and remove them, with exact money amounts and the same fixed category and IVA-treatment choices the backend accepts.

## Requirements

### Requirement: Gastos of the selected entity are listed
The system SHALL show the selected entity's gastos in a list with date, provider, category as its account code followed by its name, base amount, IVA amount and total, and SHALL show an empty state when there are none.

#### Scenario: List shown
- **WHEN** a user opens gastos for an entity that has expenses
- **THEN** each expense appears with its date, provider, category, base, IVA amount and total as returned by the backend

#### Scenario: Category shown as code and name
- **WHEN** a gasto has category 6294 and the language is Spanish
- **THEN** its row shows 6294 followed by "Material Informático"

#### Scenario: No gastos yet
- **WHEN** the selected entity has no expenses
- **THEN** the list shows an empty state with a way to add the first one

#### Scenario: Load failure
- **WHEN** the gastos cannot be loaded
- **THEN** the screen shows an error and does not present an empty list as if there were no data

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

### Requirement: Category and operation type use the backend's fixed choices
The system SHALL offer exactly the expense categories and operation types the backend accepts, SHALL show the categories grouped under their two-digit account group headings with the headings not selectable, and SHALL NOT allow free-text values for either.

#### Scenario: Category choices
- **WHEN** the user opens the category input
- **THEN** it lists the backend's 32 expense categories and nothing else, each as code and name

#### Scenario: Grouped under headings
- **WHEN** the user opens the category input
- **THEN** the accounts appear under the headings 60, 62, 63, 64, 66 and 68, in code order, and a heading cannot be chosen

#### Scenario: Backend gains a category
- **WHEN** the backend's expense categories change and the generated API types are regenerated
- **THEN** the category input reflects the new set without a separate hand-maintained list

### Requirement: Gastos can be edited and deleted
The system SHALL let the user edit any field of an existing gasto and delete a gasto after confirming, and SHALL reflect the backend's recomputed amounts afterwards.

#### Scenario: Edit
- **WHEN** the user changes a gasto's base amount and saves
- **THEN** the list shows the new base and the backend's recomputed IVA and total

#### Scenario: Edit pre-fills current values
- **WHEN** the user opens an existing gasto for editing
- **THEN** the form shows its current stored values

#### Scenario: Delete confirmed
- **WHEN** the user confirms deletion of a gasto
- **THEN** it disappears from the list

#### Scenario: Delete cancelled
- **WHEN** the user cancels the delete confirmation
- **THEN** the gasto is unchanged

### Requirement: Money is never handled as a floating-point number
The system SHALL send and receive money amounts and percentages as decimal strings and SHALL display backend-computed amounts exactly as returned, to the cent.

#### Scenario: Request payload
- **WHEN** a gasto with base amount 1234.50 is saved
- **THEN** the request body carries the amount as the string "1234.50", not a JSON number

#### Scenario: No floating-point drift
- **WHEN** a gasto with base 0.10 and a gasto with base 0.20 are listed
- **THEN** any displayed figure derived from them is the backend's value, not a client-side sum such as 0.30000000000000004

#### Scenario: Locale input
- **WHEN** the user types an amount with a comma as decimal separator
- **THEN** the amount is accepted and sent in the backend's dot-decimal string format with its digits unchanged

#### Scenario: Unparseable amount
- **WHEN** the user types text that is not a valid amount
- **THEN** the form is not submitted and the field shows an error

### Requirement: Gastos stay within the selected entity
The system SHALL only request and modify gastos through the selected entity's route and SHALL show a not-found state when the backend responds 404 for an entity or gasto.

#### Scenario: Entity no longer reachable
- **WHEN** the backend responds 404 for the selected entity's gastos
- **THEN** the screen shows a not-found state and does not display another entity's data

### Requirement: A provider can be picked from the entity's contacts when creating a gasto
The system SHALL offer, on the create gasto page, a choice among the selected entity's contacts, filterable by typing, and SHALL leave the provider fields free for manual entry when none is picked.

#### Scenario: Pick a contact
- **WHEN** the user opens the contact choice while creating a gasto and types part of a contact's name
- **THEN** the matching contacts of the selected entity are offered and no contact of another entity is

#### Scenario: Picking fills the provider fields
- **WHEN** the user picks a contact with name Telefónica and tax id A82018474
- **THEN** the provider name and provider tax id fields show those values and remain editable

#### Scenario: No contact picked
- **WHEN** the user creates a gasto without picking a contact and types the provider by hand
- **THEN** the gasto is created as before, with no contact link

#### Scenario: No contacts yet
- **WHEN** the selected entity has no contacts
- **THEN** the contact choice says there are none and the provider fields work as before

### Requirement: A picked contact's defaults pre-fill the gasto
The system SHALL fill the category, IVA rate, deductible percentage, operation type and description fields from the picked contact's defaults, only for the defaults the contact has, and SHALL leave the other fields as they were.

#### Scenario: Defaults filled and visible
- **WHEN** the user picks a contact with a default category, IVA rate 21 and deductible percentage 50
- **THEN** those fields show the category, 21 and 50 before the user submits

#### Scenario: Contact without defaults
- **WHEN** the user picks a contact that has no defaults
- **THEN** the category, IVA rate, deductible percentage, operation type and description fields keep what they showed and, if empty, the backend's defaults apply on save

#### Scenario: Fields stay editable
- **WHEN** the user changes the pre-filled category before saving
- **THEN** the gasto is saved with the changed value, not the contact's default

#### Scenario: Link sent with the gasto
- **WHEN** the user saves a gasto after picking a contact
- **THEN** the request carries that contact's id along with the provider values shown in the form

#### Scenario: Picking replaces earlier values
- **WHEN** the user picks one contact and then another
- **THEN** the provider fields show the second contact's values and the link is to the second contact

### Requirement: The contact choice is for creating, not editing
The system SHALL NOT overwrite the stored values of an existing gasto by picking a contact, and SHALL keep an existing gasto's contact link when it is edited.

#### Scenario: Edit does not offer re-filling
- **WHEN** the user opens an existing gasto for editing
- **THEN** no pick-a-contact choice is offered and the form shows the stored values

#### Scenario: Link preserved on edit
- **WHEN** the user edits and saves a gasto that is linked to a contact
- **THEN** the gasto stays linked to that contact

### Requirement: A gasto can be created together with its amortization
The system SHALL offer, on the create gasto page, a choice that the purchase is amortized, SHALL then ask for the annual amortization amount, the amortization method and the start of depreciation, and SHALL save the gasto and its asset in one request.

#### Scenario: Toggle off
- **WHEN** the user creates a gasto without choosing that it is amortized
- **THEN** the request carries no asset details and the gasto is created as before

#### Scenario: Toggle on
- **WHEN** the user chooses that the purchase is amortized
- **THEN** the page shows the annual amortization, the method, preselected as monthly, and the start of depreciation, which shows the gasto's date until changed

#### Scenario: Saved together
- **WHEN** the user saves a gasto with base 1500.00 that is amortized at 300.00 a year
- **THEN** one request carries the gasto and the amortization amounts as strings, and the new asset appears in bienes with cost 1500.00

#### Scenario: Amortization required
- **WHEN** the user chooses that the purchase is amortized and leaves the annual amortization empty
- **THEN** the form is not submitted and the field shows an error

#### Scenario: Amortization above the base
- **WHEN** the annual amortization is greater than the base amount
- **THEN** the form is not submitted and the amortization field shows an error

#### Scenario: Backend rejects the data
- **WHEN** the backend responds 422 to the combined request
- **THEN** the page stays with the user's input intact and the rejection is shown

### Requirement: The amortization choice is offered only for purchases that qualify
The system SHALL offer the amortized choice only while the gasto is taxable, 100 % deductible and outside the amortization accounts 680, 681 and 682, and SHALL explain what to do with a purchase whose IVA is not fully deductible.

#### Scenario: Qualifying gasto
- **WHEN** the gasto is taxable, 100 % deductible and in category 6293
- **THEN** the amortized choice is available

#### Scenario: Partly deductible
- **WHEN** the user sets the deductible percentage to 50
- **THEN** the amortized choice is unavailable and a note says that a purchase whose IVA is not deductible, for example because it is also used privately at the same time, is entered in bienes with its cost including IVA

#### Scenario: Choice dropped when the gasto stops qualifying
- **WHEN** the user has chosen that the purchase is amortized and then changes the operation type to exempt
- **THEN** the choice is cleared and the request carries no asset details

#### Scenario: Amortizaciones category
- **WHEN** the user picks an amortization account, category 680, 681 or 682
- **THEN** the amortized choice is unavailable

#### Scenario: Choice dropped when the category becomes an amortization account
- **WHEN** the user has chosen that the purchase is amortized and then changes the category to 681
- **THEN** the choice is cleared and the request carries no asset details

### Requirement: A gasto that has an asset says so
The system SHALL mark in the gastos list a gasto that has an asset, SHALL tell the user on its edit page that its price is deducted through the asset's amortization, and SHALL NOT offer the amortized choice when editing.

#### Scenario: Marked in the list
- **WHEN** a user opens gastos and a gasto has an asset id
- **THEN** its row shows that it is amortized, and a gasto without one shows no such mark

#### Scenario: Edit dialog note
- **WHEN** the user opens a gasto that has an asset for editing
- **THEN** the page states that its price counts in Modelo 130 through the amortization in bienes and its IVA in Modelo 303

#### Scenario: No choice when editing
- **WHEN** the user opens any existing gasto for editing
- **THEN** no amortized choice is offered and the request on saving carries no asset details

#### Scenario: Base edited
- **WHEN** the user changes the base of a gasto that has an asset and saves
- **THEN** the list shows the new base, and bienes shows the asset with the new cost

#### Scenario: Deleting is refused
- **WHEN** the user confirms deletion of a gasto that has an asset and the backend responds 409
- **THEN** the gasto stays in the list and a message says to delete its asset in bienes first

### Requirement: A gasto records its provider invoice number, country and invoice type
The system SHALL let the user enter, when creating or editing a gasto, the provider's invoice number as optional text, the provider country chosen from a list with the EU member states first, and the invoice type chosen from full invoice (F1) or simplified invoice (F2), and SHALL show the stored values when the gasto is opened for editing.

#### Scenario: Create with the new fields
- **WHEN** the user fills the required fields, invoice number "INV-1407", provider country Ireland and invoice type F2, and submits
- **THEN** the request carries invoice number "INV-1407", provider country "IE" and invoice type "F2", and the gasto is created

#### Scenario: Create without them
- **WHEN** the user creates a gasto without touching the invoice number, country or invoice type
- **THEN** the request carries no invoice number or country, and the invoice type is the backend's default F1

#### Scenario: Invoice type is preselected
- **WHEN** the create gasto page opens
- **THEN** the invoice type shows full invoice (F1)

#### Scenario: Edit pre-fills current values
- **WHEN** the user opens a gasto stored with invoice number "INV-1407", provider country US and invoice type F2 for editing
- **THEN** the form shows that number, the United States and F2

#### Scenario: Clearing the optional fields on edit
- **WHEN** the user empties the invoice number, chooses no country, and saves
- **THEN** the request sends a null invoice number and a null provider country, so both are empty afterwards

#### Scenario: Country choices
- **WHEN** the user opens the provider country choice
- **THEN** it lists the EU member states first, then the other countries, with names in the user's language

#### Scenario: VAT prefix hint
- **WHEN** the user chooses an EU member state other than Spain
- **THEN** the provider tax id field hints at that country's VAT prefix

#### Scenario: Mismatching VAT number rejected
- **WHEN** the backend responds 422 because the provider tax id does not start with the chosen country's prefix
- **THEN** the page stays with the user's input intact and the rejection is shown

### Requirement: Picking a contact fills the provider country
The system SHALL fill the provider country from the picked contact's country when a contact is picked while creating a gasto, together with the provider name and tax id, and SHALL leave it editable.

#### Scenario: Contact with a country
- **WHEN** the user picks a contact with name LinkedIn Ireland, tax id IE9740425P and country IE
- **THEN** the provider country field shows Ireland and remains editable

#### Scenario: Contact without a country
- **WHEN** the user picks a contact that has no country
- **THEN** the provider country field is empty

#### Scenario: Picking replaces an earlier country
- **WHEN** the user picks a contact with country IE and then one with country US
- **THEN** the provider country field shows the United States

#### Scenario: Country sent with the gasto
- **WHEN** the user saves a gasto after picking a contact with country IE
- **THEN** the request carries provider country "IE" along with the provider values shown in the form

### Requirement: The new gasto fields are available in Spanish and English
The system SHALL show the labels, choices and hints of the invoice number, provider country and invoice type fields in the user's chosen language.

#### Scenario: Spanish copy
- **WHEN** the language is Spanish and the gasto page is open
- **THEN** the labels and the two invoice type choices read in Spanish

#### Scenario: English copy
- **WHEN** the language is English
- **THEN** the same texts read in English

### Requirement: Account names are available in Spanish and English
The system SHALL show every gasto account and every group heading with its ContaSimple Spanish name when the language is Spanish and with an English name when it is English, and SHALL always show the numeric code.

#### Scenario: Spanish names
- **WHEN** the language is Spanish and the user opens the category input
- **THEN** account 623 reads "623. Servicios de profesionales independientes" and the group heading 62 reads "62. Servicios exteriores"

#### Scenario: English names
- **WHEN** the language is English and the user opens the category input
- **THEN** every account and heading shows an English name after its code, and no raw translation key appears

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

### Requirement: A copied gasto starts without amortization
The system SHALL start a copied gasto with the amortized choice off, whatever the source had, SHALL offer the choice on the same terms as on any create page (only while the gasto is taxable, fully deductible and outside the amortization accounts), and SHALL NOT copy the source's asset or its amortization figures.

#### Scenario: Source has an asset
- **WHEN** the user copies a gasto that has an asset
- **THEN** the amortized choice is off, the asset's annual amount, method and start date are not carried over, and saving creates a gasto without an asset

#### Scenario: User turns it on
- **WHEN** the user copies a taxable, fully deductible gasto and chooses that it is amortized
- **THEN** the page asks for the annual amortization and the method, with the method preselected as monthly and the start of depreciation showing the copy's date, as on any create page

#### Scenario: Not offered
- **WHEN** the user copies a gasto and sets its deductible percentage below 100
- **THEN** the amortized choice is not offered, as on any create page

### Requirement: A copied gasto keeps the link to the source's contact
The system SHALL link a saved copy to the same contact as its source, when the source had one, without that being a change the user must confirm, and SHALL leave the copy unlinked when the source had none.

#### Scenario: Linked source
- **WHEN** the user copies a gasto linked to a contact and saves it
- **THEN** the new gasto is linked to that contact, and its provider fields hold the copied values, not the contact's current ones

#### Scenario: Picking another contact
- **WHEN** the user picks a different contact on the copy page
- **THEN** the contact's identity replaces the copied provider fields, its defaults fill only the fields it has one for, and the copy links to the picked contact

### Requirement: A copy is validated as a new gasto
The system SHALL check a copied gasto as it checks a new one, blocking the save while a required field is empty or a figure is invalid, and SHALL keep the user's input when the backend rejects it.

#### Scenario: Required field emptied
- **WHEN** the user empties the provider name of a copy and saves
- **THEN** the form is not submitted and the field shows an error

#### Scenario: Country and tax id disagree
- **WHEN** the user changes the copied country to an EU country whose VAT prefix the tax id does not start with, and saves
- **THEN** the backend rejects it, the page stays with the input intact and the rejection is shown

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

### Requirement: A gasto can be prefilled from a provider's PDF on the create page
The system SHALL offer, on the create gasto page only, an action to choose a PDF, SHALL send it to the selected entity's PDF import and SHALL fill the form from the draft it receives, and SHALL NOT save anything until the user submits the form.

#### Scenario: Import fills the form
- **WHEN** the user chooses a PDF and the backend answers a draft with a provider, a date, a base amount and an IVA rate
- **THEN** the form shows those values, editable, and no gasto has been created

#### Scenario: Saved through the ordinary flow
- **WHEN** the user reviews an imported draft, corrects a field and saves
- **THEN** the gasto is created by the same request and validation as one typed by hand, with the corrected value

#### Scenario: Not offered when editing
- **WHEN** the user opens an existing gasto for editing
- **THEN** no PDF import action is shown

#### Scenario: Entity switched
- **WHEN** the user switches the selected entity while an import is in progress
- **THEN** the draft is not applied to the form of the other entity

### Requirement: Each imported field shows how it was obtained
The system SHALL mark every field of an imported draft as read from the document, suggested, to be filled in, or to be checked with the reason, in a way that does not depend on colour alone, SHALL list the draft's warnings above the form, and SHALL clear a field's mark when the user edits it.

#### Scenario: Missing field marked
- **WHEN** the draft has no category
- **THEN** the category field is marked as to be filled in and the form cannot be submitted until it is chosen, as for any gasto

#### Scenario: Warning shown with its reason
- **WHEN** the draft marks the amounts `warning` because base and IVA do not add up to the total
- **THEN** the amount fields are marked and the reason is shown next to them

#### Scenario: Warning states the total
- **WHEN** the draft warns that the document only states a total and the warning carries that total and its currency
- **THEN** the warning text, in the selected language, shows that amount formatted for it (88,56 € in Spanish, €88.56 in English)

#### Scenario: Mark cleared on edit
- **WHEN** the user edits a field marked as suggested
- **THEN** the mark on that field disappears

#### Scenario: Provider recognised
- **WHEN** the draft names a recognised provider
- **THEN** the page tells the user which provider's layout was read, and for an unrecognised one says that only the unambiguous fields were filled

### Requirement: An import keeps what the user already typed unless they agree
The system SHALL ask for confirmation before an import replaces fields the user has already changed, SHALL fill only the fields the draft has a value for, and SHALL leave the others as they were.

#### Scenario: Form untouched
- **WHEN** the user imports a PDF into an untouched form
- **THEN** the draft's fields are filled without a question

#### Scenario: Typed input present
- **WHEN** the user has typed a description and then imports a PDF
- **THEN** the page asks before replacing, and cancelling leaves every field as it was

#### Scenario: Missing fields keep their value
- **WHEN** the draft has no description and the user had typed one and agreed to the import
- **THEN** the typed description is kept

#### Scenario: Import leaves unsaved changes
- **WHEN** a draft has been applied and the user navigates away without saving
- **THEN** the page asks "Leave without saving?" as for any other unsaved input

### Requirement: An imported foreign-currency draft goes through the rate lookup
The system SHALL, for a draft in USD, select that currency and show the original amount, SHALL request the euro reference rate for the draft's date as for a gasto typed in USD, and SHALL NOT show or send a euro base typed from the document.

#### Scenario: USD invoice imported
- **WHEN** the draft has currency USD, original amount 20.00 and a date
- **THEN** the form is in USD with 20.00 as the original amount, the rate lookup runs for that date and the euro amount is the backend's preview

#### Scenario: No rate available
- **WHEN** the lookup finds no rate for the date
- **THEN** the form behaves as for a USD gasto typed by hand, with the existing manual-rate option

### Requirement: A rejected or empty import changes nothing
The system SHALL show the backend's reason when it rejects a file, SHALL show a warning, and no filled field, when the draft says the document is an issued invoice, and SHALL leave the form exactly as it was in both cases.

#### Scenario: Rejected file
- **WHEN** the backend answers 422 because the PDF has no readable text
- **THEN** the page shows that reason and the form is unchanged

#### Scenario: File too large
- **WHEN** the backend answers 413
- **THEN** the page says the file is too large and the form is unchanged

#### Scenario: Issued invoice
- **WHEN** the draft says the document is an invoice the entity issued
- **THEN** the page warns that it looks like an issued invoice and fills no field

#### Scenario: Request fails
- **WHEN** the import request fails for a network or server reason
- **THEN** the page shows an error with a way to try again and the form is unchanged

### Requirement: The import is available in both languages
The system SHALL show the import action, field marks, warnings and errors in Spanish and English according to the selected language, and the warnings the backend sends SHALL be shown through message codes the page translates, not as backend text.

#### Scenario: Spanish warning
- **WHEN** the language is Spanish and the draft warns that the amounts do not add up
- **THEN** the page shows the Spanish wording for that warning
