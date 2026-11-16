# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: The PDF can be opened from the edit dialog`
- TO: `### Requirement: The PDF can be opened from the edit page`

- FROM: `### Requirement: An income can be marked as issued from the edit dialog`
- TO: `### Requirement: An income can be marked as issued from the edit page`

## MODIFIED Requirements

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
