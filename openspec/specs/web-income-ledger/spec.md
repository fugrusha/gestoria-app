# web-income-ledger Specification

## Purpose

Lets a user keep the selected entity's Libro de Ingresos from the browser: see its incomes, and add, correct and remove them, with exact money amounts and the same fixed IVA-treatment choices the backend accepts.

## Requirements

### Requirement: Incomes of the selected entity are listed
The system SHALL show the selected entity's incomes in a list with issue date, invoice number, client, category as its account code followed by its name, base amount, IVA amount, IRPF withholding amount and total, and SHALL show an empty state when there are none.

#### Scenario: List shown
- **WHEN** a user opens ingresos for an entity that has incomes
- **THEN** each income appears with its issue date, invoice number, client, category, base, IVA amount, withholding amount and total as returned by the backend

#### Scenario: Category shown as code and name
- **WHEN** an income has category 705 and the language is Spanish
- **THEN** its row shows 705 followed by "Prestación de servicios"

#### Scenario: No incomes yet
- **WHEN** the selected entity has no incomes
- **THEN** the list shows an empty state with a way to add the first one

#### Scenario: Loading
- **WHEN** the incomes are being fetched
- **THEN** a loading indicator is shown and neither an empty state nor amounts are shown

#### Scenario: Load failure
- **WHEN** the incomes cannot be loaded
- **THEN** the screen shows an error with a way to retry and does not present an empty list as if there were no data

### Requirement: The incomes list can be filtered and sorted
The system SHALL let the user filter the list by text and sort it by column, without changing any displayed amount.

#### Scenario: Filter by text
- **WHEN** the user types part of a client name, invoice number, tax id or description
- **THEN** only the incomes containing that text are listed, and a message says so when none match

#### Scenario: Sort by amount
- **WHEN** the user sorts by base amount
- **THEN** the rows are ordered numerically by that amount and each amount is still shown exactly as the backend returned it

### Requirement: Incomes can be created
The system SHALL let the user create an income with invoice number, issue date, client name, optional client tax id and description, category, base amount, IVA rate, IRPF withholding rate and operation type, and SHALL show the stored result in the list.

#### Scenario: Create with required fields
- **WHEN** the user fills invoice number, issue date, client and base amount and submits
- **THEN** the income is created with category 705 and the backend's defaults for IVA rate, withholding rate and operation type, and appears in the list with computed amounts

#### Scenario: Create with all fields
- **WHEN** the user also sets IVA rate 10, withholding rate 7, operation type exempt and category 7098
- **THEN** the created income is stored with those values and the list shows the backend's computed amounts

#### Scenario: Missing required input
- **WHEN** the user submits without an invoice number, issue date, client or base amount
- **THEN** the form is not submitted and indicates which fields are missing

#### Scenario: Backend rejects the data
- **WHEN** the backend responds 422 to a create or update
- **THEN** the form stays open with the user's input intact and the rejection is shown

### Requirement: Operation type uses the backend's fixed choices
The system SHALL offer exactly the operation types the backend accepts for incomes and SHALL NOT allow a free-text value.

#### Scenario: Operation type choices
- **WHEN** the user opens the operation type input
- **THEN** it lists the backend's operation types and nothing else, with "Default (taxable)" additionally offered when creating

#### Scenario: Backend gains an operation type
- **WHEN** the backend's operation types change and the generated API types are regenerated
- **THEN** the input reflects the new set without a separate hand-maintained list

### Requirement: Incomes can be edited and deleted
The system SHALL let the user edit any field of an existing income and delete an income after confirming, and SHALL reflect the backend's recomputed amounts afterwards.

#### Scenario: Edit
- **WHEN** the user changes an income's base amount and saves
- **THEN** the list shows the new base and the backend's recomputed IVA, withholding and total

#### Scenario: Edit pre-fills current values
- **WHEN** the user opens an existing income for editing
- **THEN** the form shows its current stored values, including IVA rate and withholding rate

#### Scenario: Clearing an optional field
- **WHEN** the user empties an income's client tax id or description and saves
- **THEN** the stored value is cleared

#### Scenario: Delete confirmed
- **WHEN** the user confirms deletion of an income
- **THEN** it disappears from the list

#### Scenario: Delete cancelled
- **WHEN** the user cancels the delete confirmation
- **THEN** the income is unchanged

#### Scenario: Delete fails
- **WHEN** the backend rejects the deletion
- **THEN** the income stays in the list and the failure is shown

### Requirement: Money is never handled as a floating-point number
The system SHALL send and receive income amounts and percentages as decimal strings and SHALL display backend-computed amounts exactly as returned, to the cent.

#### Scenario: Request payload
- **WHEN** an income with base amount 1234.50 and withholding rate 15 is saved
- **THEN** the request body carries both as strings ("1234.50" and "15"), not JSON numbers

#### Scenario: No client-side arithmetic
- **WHEN** incomes are listed
- **THEN** every displayed IVA, withholding and total figure is the backend's value, never a figure computed in the browser

#### Scenario: Locale input
- **WHEN** the user types an amount with a comma as decimal separator
- **THEN** the amount is accepted and sent in the backend's dot-decimal string format with its digits unchanged

#### Scenario: Unparseable amount
- **WHEN** the user types text that is not a valid amount or a percentage outside 0 to 100
- **THEN** the form is not submitted and the field shows an error

### Requirement: Incomes stay within the selected entity
The system SHALL only request and modify incomes through the selected entity's route and SHALL show a not-found state when the backend responds 404 for an entity or income.

#### Scenario: Entity no longer reachable
- **WHEN** the backend responds 404 for the selected entity's incomes
- **THEN** the screen shows a not-found state and does not display another entity's data

#### Scenario: Switching entity
- **WHEN** the user switches legal entity while viewing ingresos
- **THEN** the incomes of the newly selected entity are shown and a slow response for the previous entity never replaces them

### Requirement: Ingresos is reachable from the main navigation
The system SHALL offer an Ingresos link in the main navigation for signed-in users and SHALL serve the screen at `/ingresos` behind the same session and entity gate as gastos.

#### Scenario: Navigate to incomes
- **WHEN** a signed-in user with a selected entity follows the Ingresos link
- **THEN** the incomes screen opens and the link is marked as the current page

#### Scenario: Signed out
- **WHEN** a visitor without a session opens `/ingresos`
- **THEN** they are sent to the sign-in page

### Requirement: The client country can be set on an income
The system SHALL let the user choose an optional client country when creating or editing an income, from a fixed list of countries, SHALL pre-fill it when editing, and SHALL explain that an EU client's VAT number must start with its country's prefix.

#### Scenario: Create with a country
- **WHEN** the user fills the required fields, chooses Germany and enters tax id DE123456789
- **THEN** the income is created with client country DE and appears in the list

#### Scenario: Country left empty
- **WHEN** the user leaves the client country empty
- **THEN** no country is sent and the income is created without one

#### Scenario: Edit pre-fills the country
- **WHEN** the user opens an income with client country FR for editing
- **THEN** the country input shows France

#### Scenario: Clearing the country
- **WHEN** the user clears the country of an income and saves
- **THEN** the stored client country is cleared

#### Scenario: Prefix hint
- **WHEN** the user has chosen an EU country other than Spain
- **THEN** the tax id field tells them its VAT prefix, such as "Starts with DE" and, for Greece, "Starts with EL"

#### Scenario: Backend rejects a mismatching prefix
- **WHEN** the backend responds 422 because the tax id prefix does not match the country
- **THEN** the form stays open with the user's input intact and the rejection is shown

#### Scenario: Country list
- **WHEN** the user opens the country input
- **THEN** it lists the EU member states first and other countries after them, each by name in the current language, and offers no free-text value

### Requirement: A client can be picked from the entity's contacts when creating an income
The system SHALL offer, on the create income page, a choice among the selected entity's contacts, filterable by typing, and SHALL leave the client fields free for manual entry when none is picked.

#### Scenario: Pick a contact
- **WHEN** the user opens the contact choice while creating an income and types part of a contact's name
- **THEN** the matching contacts of the selected entity are offered and no contact of another entity is

#### Scenario: Picking fills the client fields
- **WHEN** the user picks a contact with name Acme GmbH, country Germany and tax id DE123456789
- **THEN** the client name, client country and client tax id fields show those values and remain editable

#### Scenario: No contact picked
- **WHEN** the user creates an income without picking a contact and types the client by hand
- **THEN** the income is created as before, with no contact link

#### Scenario: No contacts yet
- **WHEN** the selected entity has no contacts
- **THEN** the contact choice says there are none and the client fields work as before

### Requirement: A picked contact's defaults pre-fill the income
The system SHALL fill the IVA rate, operation type, IRPF withholding rate, description and category fields from the picked contact's defaults, only for the defaults the contact has, and SHALL leave the other fields as they were.

#### Scenario: Defaults filled and visible
- **WHEN** the user picks a contact with default IVA rate 0, operation type non-subject and IRPF withholding rate 0
- **THEN** those three fields show 0, non-subject and 0 before the user submits

#### Scenario: Default income category filled
- **WHEN** the user picks a contact whose default income category is 7098
- **THEN** the category field shows 7098 before the user submits

#### Scenario: Contact without defaults
- **WHEN** the user picks a contact that has no defaults
- **THEN** the IVA rate, operation type, IRPF withholding rate, description and category fields keep what they showed and, if empty, the backend's defaults apply on save

#### Scenario: Fields stay editable
- **WHEN** the user changes the pre-filled IVA rate before saving
- **THEN** the income is saved with the changed value, not the contact's default

#### Scenario: Link sent with the income
- **WHEN** the user saves an income after picking a contact
- **THEN** the request carries that contact's id along with the client values shown in the form

#### Scenario: Picking replaces earlier values
- **WHEN** the user picks one contact and then another
- **THEN** the client fields show the second contact's values and the link is to the second contact

### Requirement: The contact choice is for creating, not editing
The system SHALL NOT overwrite the stored values of an existing income by picking a contact, and SHALL keep an existing income's contact link when it is edited.

#### Scenario: Edit does not offer re-filling
- **WHEN** the user opens an existing income for editing
- **THEN** no pick-a-contact choice is offered and the form shows the stored values

#### Scenario: Link preserved on edit
- **WHEN** the user edits and saves an income that is linked to a contact
- **THEN** the income stays linked to that contact

### Requirement: The invoice number is suggested and stays editable
The system SHALL prefill the invoice number of a new income with the backend's suggestion for the issue date's year, or for the current year while no issue date is chosen, SHALL re-suggest when the issue date's year changes while the user has not typed in the number field, and SHALL leave the field editable.

#### Scenario: Prefilled on open
- **WHEN** the user opens the create income page for an entity whose highest 2026 number is 260004 and the current year is 2026
- **THEN** the invoice number field shows 260005

#### Scenario: Issue date in another year
- **WHEN** the user, without having edited the number, sets an issue date in 2027
- **THEN** the field shows the backend's suggestion for 2027, such as 270001

#### Scenario: Typed number is kept
- **WHEN** the user types their own invoice number and then changes the issue date to another year
- **THEN** the typed number stays

#### Scenario: Suggestion can be overwritten
- **WHEN** the user replaces the suggested number with A-17 and saves
- **THEN** the income is created with number A-17

#### Scenario: Suggestion unavailable
- **WHEN** the suggestion cannot be fetched
- **THEN** the field stays empty and editable and the page still works

#### Scenario: Duplicate number refused
- **WHEN** the backend responds 409 because the number is already used by another income
- **THEN** the page stays with the user's input intact and says the number is already in use

#### Scenario: Editing shows the stored number
- **WHEN** the user opens an existing income for editing
- **THEN** the field shows its stored number and no suggestion replaces it

### Requirement: The client address and notes can be entered on an income
The system SHALL let the user enter an optional client address and optional notes, each over several lines, when creating or editing an income, SHALL show the stored values when editing, and SHALL clear a value when its field is emptied and saved.

#### Scenario: Create with address and notes
- **WHEN** the user fills the required fields, a two-line client address and notes and submits
- **THEN** the income is created with both values, line breaks kept

#### Scenario: Left empty
- **WHEN** the user leaves both fields empty on a new income
- **THEN** neither is sent

#### Scenario: Edit pre-fills them
- **WHEN** the user opens an income that has a client address and notes for editing
- **THEN** both fields show the stored values

#### Scenario: Clearing them
- **WHEN** the user empties the notes of an income and saves
- **THEN** the stored notes are cleared

### Requirement: A picked contact's address fills the client address
The system SHALL copy the picked contact's address into the client address field of a new income, replacing the field's earlier value, leaving the field empty when the contact has none, and keeping it editable.

#### Scenario: Address copied
- **WHEN** the user picks a contact that has an address
- **THEN** the client address field shows that address and it remains editable

#### Scenario: Contact without an address
- **WHEN** the user picks a contact that has no address after another contact with one
- **THEN** the client address field is empty

#### Scenario: Copy, not link
- **WHEN** the user saves the income after editing the copied address
- **THEN** the income stores the edited address and the contact's own address is unchanged

### Requirement: A legal mention is suggested for notes by operation type
The system SHALL fill the notes of an income with an English sentence suggested for its operation type and client country, on the create page and on the edit page when the operation type, client country or client tax id is changed, only while the notes are empty or still equal the previous suggestion, and SHALL leave the notes editable.

#### Scenario: Non-subject service to an EU business
- **WHEN** the user chooses operation type non-subject, client country Germany and tax id DE123456789 while the notes are empty
- **THEN** the notes contain "Reverse charge" and "Inversión del sujeto pasivo", state that VAT is not charged because the place of supply is the customer's establishment, cite art. 69.Uno.1.º Ley 37/1992 and arts. 44 and 196 of Directive 2006/112/EC, and give the customer VAT number DE123456789

#### Scenario: Non-subject service to a business outside the EU
- **WHEN** the user chooses operation type non-subject and client country United Kingdom while the notes are empty
- **THEN** the notes say the service is not subject to Spanish VAT because the customer is a business established outside the European Union, cite arts. 4 and 69.Uno.1.º Ley 37/1992, and do not mention reverse charge or "inversión del sujeto pasivo"

#### Scenario: Exempt operation
- **WHEN** the user chooses operation type exempt while the notes are empty
- **THEN** the notes contain "VAT-exempt transaction." without an article number, which the user can add

#### Scenario: No suggestion for other cases
- **WHEN** the operation type is taxable or reverse charge, or non-subject with client country Spain or no country
- **THEN** no sentence is suggested and notes that still equal a previous suggestion are emptied

#### Scenario: Country or tax id change updates the suggestion
- **WHEN** the user changes the client country from Germany to the United Kingdom while the notes still equal the previous suggestion
- **THEN** the notes change to the non-EU sentence

#### Scenario: Edited notes are never overwritten
- **WHEN** the user has changed the suggested sentence or typed their own notes and then changes the operation type or country
- **THEN** the notes keep what the user wrote

#### Scenario: Picking a contact applies it
- **WHEN** the user picks a contact whose defaults set operation type non-subject and whose country is Germany
- **THEN** the notes receive the EU suggestion

#### Scenario: Stored notes not replaced on open
- **WHEN** the user opens an existing income that has notes
- **THEN** the notes show the stored text and nothing replaces it until the user changes the operation type, country or tax id

### Requirement: The PDF can be opened from the edit page
The system SHALL offer a PDF button on the edit income page that requests the saved income's PDF with the user's session and shows it in a new browser tab, SHALL disable it while the form has unsaved changes, and SHALL NOT offer it when creating.

#### Scenario: Open the PDF
- **WHEN** the user opens an existing income and chooses the PDF button
- **THEN** a request for that income's PDF is sent with the session's credentials and the document opens in a new tab

#### Scenario: Unsaved changes
- **WHEN** the user has changed any field of the form without saving
- **THEN** the PDF button is disabled and a hint says to save first

#### Scenario: Saved again
- **WHEN** the user saves the changes and reopens the income
- **THEN** the PDF button is enabled and the PDF reflects the saved values

#### Scenario: Not offered when creating
- **WHEN** the user opens the create income page
- **THEN** there is no PDF button

#### Scenario: PDF cannot be produced
- **WHEN** the backend rejects or fails the PDF request
- **THEN** the page stays and shows the failure, and nothing is opened

### Requirement: An income can be marked as issued from the edit page
The system SHALL offer a "Mark as issued" button on the edit income page for an income that is not issued, SHALL warn that the action cannot be reverted and ask for confirmation before sending the request, and SHALL show an "Issued on" badge instead once the income is issued.

#### Scenario: Button and tooltip
- **WHEN** the user opens an income that is not issued for editing
- **THEN** the page shows a "Mark as issued" button whose tooltip says it cannot be reverted

#### Scenario: Confirmation required
- **WHEN** the user chooses the button
- **THEN** a confirmation opens that says the action cannot be undone, focuses Cancel, and no request has been sent yet

#### Scenario: Cancelled
- **WHEN** the user cancels the confirmation
- **THEN** no request is sent and the income stays not issued

#### Scenario: Confirmed
- **WHEN** the user confirms
- **THEN** the issue request is sent, the button is replaced by a badge "Issued on" with the date as DD/MM/YYYY, and the page stays

#### Scenario: Unsaved changes
- **WHEN** the user has changed any field of the form without saving
- **THEN** the button is disabled and a hint says to save first

#### Scenario: Already issued
- **WHEN** the user opens an income that is already issued
- **THEN** the page shows the "Issued on" badge with its date, no "Mark as issued" button, and a notice that editing does not change copies already sent

#### Scenario: Issued income can still be saved
- **WHEN** the user changes a field of an issued income and saves
- **THEN** the income is updated and the badge is unchanged

#### Scenario: Not offered when creating
- **WHEN** the user opens the create income page
- **THEN** there is no "Mark as issued" button and no badge

#### Scenario: Issuing fails
- **WHEN** the backend rejects or fails the issue request
- **THEN** the page stays, shows the failure and the income stays not issued

### Requirement: The new income fields are available in Spanish and English
The system SHALL show the labels, hints, errors, tooltip, confirmation, badge, notice and buttons of the invoice-number, address, notes, PDF and issued features in the language chosen for the browser, while the suggested legal mention stays in English because the invoice is in English.

#### Scenario: Spanish issued copy
- **WHEN** the language is Spanish and the edit page of an income is open
- **THEN** the "Mark as issued" button, its tooltip, the confirmation, and for an issued income the badge and the notice are in Spanish

#### Scenario: Spanish copy
- **WHEN** the language is Spanish and the create income page is open
- **THEN** the labels of the address and notes fields and the duplicate-number message are in Spanish

#### Scenario: Mention stays English
- **WHEN** the language is Spanish and a legal mention is suggested
- **THEN** the suggested text is the English sentence

### Requirement: The income category uses the backend's fixed choices
The system SHALL offer exactly the income categories the backend accepts, grouped under the headings 70, 74, 75 and 76 with the headings not selectable, SHALL preselect 705 when creating, and SHALL NOT allow a free-text value.

#### Scenario: Category choices
- **WHEN** the user opens the category input
- **THEN** it lists the backend's 9 income categories and nothing else, each as code and name, under the headings 70, 74, 75 and 76

#### Scenario: Preselected on create
- **WHEN** the user opens the create income page
- **THEN** the category input shows 705

#### Scenario: Edit shows the stored category
- **WHEN** the user opens an existing income with category 740 for editing
- **THEN** the category input shows 740 and saving a change to it stores the new value

#### Scenario: Backend gains a category
- **WHEN** the backend's income categories change and the generated API types are regenerated
- **THEN** the input reflects the new set without a separate hand-maintained list

### Requirement: Income account names are available in Spanish and English
The system SHALL show every income account and group heading with its ContaSimple Spanish name when the language is Spanish and with an English name when it is English, and SHALL always show the numeric code.

#### Scenario: Spanish names
- **WHEN** the language is Spanish and the user opens the category input
- **THEN** account 7098 reads "7098. Otras prestaciones de servicios" and the group heading 74 reads "74. Subvenciones"

#### Scenario: English names
- **WHEN** the language is English and the user opens the category input
- **THEN** every account and heading shows an English name after its code, and no raw translation key appears

### Requirement: A copied ingreso starts with the source's values, a new number and today's date
The system SHALL prefill a copied ingreso with the source's client name, tax id, country and address, description, base amount (or, for a foreign-currency source, its currency and original amount), IVA rate, IRPF withholding rate, operation type, category, notes and payment IBAN, with the issue date set to today's local date, and SHALL NOT copy the invoice number, the issued stamp or the exchange rate and its date.

#### Scenario: Values copied
- **WHEN** the user copies an ingreso for client Acme with base 1200.00, IVA 21 %, IRPF 15 % and category 705
- **THEN** the form shows those values and the same client details, description and notes

#### Scenario: New number
- **WHEN** the user copies an ingreso numbered 260007
- **THEN** the invoice number is the backend's suggestion for the issue date's year, not 260007, and stays editable

#### Scenario: Today's date
- **WHEN** the user copies an ingreso issued on an earlier date
- **THEN** the issue date is today's date in the user's time zone, and the number suggestion follows that date's year

#### Scenario: Not issued
- **WHEN** the user copies an ingreso that was marked as issued and saves the copy
- **THEN** the new ingreso is not shown as issued

#### Scenario: Notes kept
- **WHEN** the user copies an ingreso whose notes were edited by hand
- **THEN** the notes are copied as they are, and a legal mention suggestion does not replace them until the operation type, country or tax id changes

#### Scenario: Payment IBAN kept
- **WHEN** the user copies an ingreso whose payment IBAN is that of one of the entity's accounts, or of none
- **THEN** the copy shows the same payment IBAN, the matching account or the stored IBAN as its own option, and saving sends it

#### Scenario: Source without payment details
- **WHEN** the user copies an ingreso that has no payment IBAN, for an entity that has exactly one account
- **THEN** the copy has no payment IBAN either, because the source's choice is copied and the single-account preselection applies to new ingresos only

#### Scenario: Foreign-currency source
- **WHEN** the user copies an ingreso in USD with original amount 1000.00 and rate 1.0840
- **THEN** the copy shows currency USD and original amount 1000.00, and asks for the rate of today's date as a new ingreso does, instead of reusing 1.0840

### Requirement: A copied ingreso keeps the link to the source's contact
The system SHALL link a saved copy to the same contact as its source, when the source had one, without that being a change the user must confirm, and SHALL leave the copy unlinked when the source had none.

#### Scenario: Linked source
- **WHEN** the user copies an ingreso linked to a contact and saves it
- **THEN** the new ingreso is linked to that contact, and its client fields hold the copied values, not the contact's current ones

#### Scenario: Contact since deleted
- **WHEN** the source's contact was deleted, so the source has no link
- **THEN** the copy is saved without a link and no error is shown

#### Scenario: Picking another contact
- **WHEN** the user picks a different contact on the copy page
- **THEN** the contact's values replace the copied client fields as on any create page, and the copy links to the picked contact

### Requirement: A copy is validated as a new ingreso
The system SHALL check a copied ingreso as it checks a new one: a duplicate invoice number is rejected, a missing required field blocks saving, and the IVA rate, IRPF rate and operation type SHALL be sent as the form holds them.

#### Scenario: Duplicate number
- **WHEN** the user types the invoice number of an existing ingreso into a copy and saves
- **THEN** the backend rejects it, the page stays with the input intact and the duplicate-number message is shown

#### Scenario: Required field emptied
- **WHEN** the user empties the client name of a copy and saves
- **THEN** the form is not submitted and the field shows an error

### Requirement: A payment account can be chosen on an income
The system SHALL offer, on the create and edit pages of an ingreso, a choice of the selected entity's bank accounts, each shown with its label and its IBAN in groups of four, and a choice of no payment details, and SHALL send the chosen account's IBAN as the income's payment IBAN.

#### Scenario: Choosing an account
- **WHEN** the user chooses one of two accounts on the create page and saves
- **THEN** the request carries that account's IBAN as the payment IBAN

#### Scenario: No payment details
- **WHEN** the user chooses no payment details, or leaves the field untouched on an entity with several accounts
- **THEN** the income is saved without a payment IBAN

#### Scenario: Entity without accounts
- **WHEN** the selected entity has no bank accounts
- **THEN** the field offers only the choice of no payment details and says where accounts are added

#### Scenario: Exactly one account is preselected on create
- **WHEN** the user opens the create page of an entity that has exactly one bank account
- **THEN** that account is chosen, and leaving the page without typing is not an unsaved change

#### Scenario: No default with several accounts
- **WHEN** the user opens the create page of an entity that has two or more bank accounts
- **THEN** no account is chosen until the user picks one

#### Scenario: Edit shows the stored choice
- **WHEN** the user opens an income whose payment IBAN equals an account's IBAN
- **THEN** that account is the chosen one

#### Scenario: A stored IBAN that matches no account
- **WHEN** the user opens an income whose payment IBAN belongs to no account of the entity, because the account was deleted or changed
- **THEN** that IBAN appears as its own option, is the chosen one, and is kept when the income is saved without touching the field

#### Scenario: Accounts that load late
- **WHEN** the accounts arrive after the page has opened
- **THEN** the stored choice is still shown and the user's own pick is not replaced

#### Scenario: Accounts cannot be loaded
- **WHEN** the request for the accounts fails
- **THEN** the page still opens, the field shows only the stored IBAN, if any, and the form can be saved

### Requirement: The payment account choice is available in Spanish and English
The system SHALL show the label, the no-payment-details choice and the hint of the payment account field in the language chosen for the browser, keeping the term IBAN as it is.

#### Scenario: Spanish copy
- **WHEN** the language is Spanish and the create page of an ingreso is open
- **THEN** the payment account field and its choices read in Spanish

#### Scenario: English copy
- **WHEN** the language is English
- **THEN** the same texts read in English

### Requirement: An ingreso can be entered in a foreign currency
The system SHALL offer on the create and edit pages of an ingreso a currency choice of euro and US dollar, euro being the default, and, for a foreign currency, SHALL replace the base amount field with an original amount in that currency and show the exchange rate, the rate date, the rate source and the euro base derived by the backend, sending the currency, original amount, rate, rate date and source and no base amount.

#### Scenario: Euro is the default
- **WHEN** the user opens the create page
- **THEN** the currency is euro and the form is as before, with a base amount field and none of the foreign-currency fields

#### Scenario: Choosing a foreign currency
- **WHEN** the user chooses US dollar
- **THEN** the base amount field is replaced by an original amount field and the rate, rate date, source and euro base appear

#### Scenario: Saving
- **WHEN** the user fills the original amount 1000,00 with rate 1,0840 on rate date 14/11/2026 and saves
- **THEN** the request carries currency USD, original amount "1000.00", rate "1.0840", the rate date and the source, carries no base amount, and the list shows the backend's euro base and amounts

#### Scenario: Original amount required
- **WHEN** the user saves a USD ingreso without an original amount
- **THEN** the save is refused with a message on that field and nothing is sent

#### Scenario: Back to euro
- **WHEN** the user switches the currency back to euro
- **THEN** the foreign-currency fields are hidden and the form sends a base amount as before

#### Scenario: Edit page of a USD ingreso
- **WHEN** the user opens a stored USD ingreso
- **THEN** its currency, original amount, rate, rate date and source are shown as stored, and no rate is looked up until the user changes the currency or the rate date

### Requirement: The rate is looked up for the rate date and can be overwritten
The system SHALL fill the rate from the backend's lookup when a foreign currency is chosen on a new ingreso and whenever the rate date or the currency changes while the rate has not been typed, SHALL let the rate date follow the issue date until it is edited, SHALL show the observation date and a notice when it differs from the rate date, and SHALL set the source to manual when the user types a rate.

#### Scenario: Rate filled on choosing the currency
- **WHEN** the user chooses US dollar with an issue date of 14/11/2026 and the lookup answers 1.0840 for that day
- **THEN** the rate field shows 1.0840, the rate date is 14/11/2026 and the source reads as the ECB reference rate

#### Scenario: Rate date follows the issue date
- **WHEN** the user changes the issue date and has not edited the rate date
- **THEN** the rate date changes with it and the rate is looked up again

#### Scenario: Rate date edited
- **WHEN** the user edits the rate date and then changes the issue date
- **THEN** the rate date stays as the user set it

#### Scenario: Day without a rate
- **WHEN** the rate date is a Saturday and the lookup answers with Friday's observation
- **THEN** the rate is Friday's, the observation date is shown, and a notice says the rate is from the previous working day

#### Scenario: Typed rate
- **WHEN** the user types a rate of 1,1 over a looked-up one
- **THEN** the rate is sent as "1.1" with source manual, the euro base follows it, and changing the rate date afterwards does not overwrite it

#### Scenario: Digits kept
- **WHEN** the user types a rate with up to eight decimals, with a comma or a dot
- **THEN** it is accepted and sent in dot form with its digits unchanged, and a rate with nine decimals, zero or a negative one is refused on the field

#### Scenario: Lookup in flight
- **WHEN** the rate date changes while an earlier lookup is pending
- **THEN** only the answer for the latest date is used

### Requirement: A failed lookup does not block the form
The system SHALL, when the rate lookup fails, show that the rate could not be fetched and ask the user to type it, and SHALL still let the ingreso be saved with a typed rate and the manual source.

#### Scenario: ECB unavailable
- **WHEN** the lookup answers 502
- **THEN** the form shows a message that the ECB rate could not be fetched, the rate field is empty and editable, and no rate is invented

#### Scenario: No rate in reach
- **WHEN** the lookup answers 404
- **THEN** the form shows a message that no rate was found for the date and asks for one to be typed

#### Scenario: Saving after a failure
- **WHEN** the user types a rate after a failed lookup and saves
- **THEN** the ingreso is created with that rate and source manual

#### Scenario: Retry
- **WHEN** the lookup failed and the user changes the rate date
- **THEN** the lookup is tried again

### Requirement: The euro base is shown from the backend
The system SHALL show the euro base of a foreign-currency ingreso as the backend's conversion of the typed original amount at the shown rate, without computing it in the browser, and SHALL show nothing for it while the amount or rate is missing or invalid.

#### Scenario: Preview
- **WHEN** the user has original amount 1000.00 and rate 1.0840
- **THEN** the form shows the euro base 922.51 as formatted from the backend's answer

#### Scenario: Incomplete input
- **WHEN** the original amount is empty or the rate is invalid
- **THEN** no euro base is shown and no conversion is requested

#### Scenario: Typing quickly
- **WHEN** the user changes the amount several times in a row
- **THEN** the euro base shown is the one for the latest input

### Requirement: The ECB caveat is shown with the rate
The system SHALL show next to the exchange rate that it is the ECB's euro reference rate, published for information purposes only, that it is converted at the devengo date and not the payment date, and that the figures are a draft the user checks.

#### Scenario: Caveat visible
- **WHEN** a foreign currency is chosen
- **THEN** the rate field's hint states the source, the information-only caveat and that the conversion is at the rate date

#### Scenario: Manual source
- **WHEN** the rate was typed
- **THEN** the source reads as manual and the caveat about ECB publication is replaced by a note that the user answers for the rate

### Requirement: Unsaved changes include the foreign-currency fields
The system SHALL count a changed currency, original amount, rate or rate date as an unsaved change, and SHALL NOT count the rate, rate date or source the form filled in itself.

#### Scenario: Typed amount
- **WHEN** the user chooses US dollar, types an original amount and leaves
- **THEN** the form asks "Leave without saving?"

#### Scenario: Filled by the form
- **WHEN** the user opens a copy of a USD ingreso and does not touch it
- **THEN** leaving does not ask

### Requirement: The foreign-currency fields are available in Spanish and English
The system SHALL show the labels, hints, notices and error messages of the currency choice, the original amount, the rate, the rate date, the source and the euro base in the language chosen for the browser, keeping the terms IVA and ECB unchanged.

#### Scenario: Spanish copy
- **WHEN** the language is Spanish and US dollar is chosen
- **THEN** the foreign-currency fields, the caveat and the failure messages read in Spanish, with the rate in comma form

#### Scenario: English copy
- **WHEN** the language is English
- **THEN** the same texts read in English with the rate in dot form
