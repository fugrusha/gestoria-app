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
The system SHALL let the user create a gasto with category, provider name, optional provider tax id and description, date, base amount, IVA rate, deductible percentage and operation type, and SHALL show the stored result in the list.

#### Scenario: Create with required fields
- **WHEN** the user fills category, provider, date and base amount and submits
- **THEN** the gasto is created with the backend's defaults for IVA rate, deductible percentage and operation type, and appears in the list with computed amounts

#### Scenario: Create with all fields
- **WHEN** the user also sets IVA rate 10, deductible percentage 50 and operation type taxable
- **THEN** the created gasto is stored with those values and the list shows the backend's computed amounts

#### Scenario: Missing required input
- **WHEN** the user submits without a category, provider, date or base amount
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
The system SHALL prefill a copied gasto with the source's provider name, tax id and country, invoice type, description, category, base amount, IVA rate, deductible percentage and operation type, with the date set to today's local date, and SHALL leave the provider's invoice number empty.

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
