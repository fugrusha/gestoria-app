## ADDED Requirements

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
