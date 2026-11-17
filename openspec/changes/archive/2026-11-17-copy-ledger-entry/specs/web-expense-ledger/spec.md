# Spec Delta

## ADDED Requirements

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
