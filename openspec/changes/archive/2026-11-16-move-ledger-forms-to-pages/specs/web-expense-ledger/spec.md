# Spec Delta

## MODIFIED Requirements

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

### Requirement: The new gasto fields are available in Spanish and English
The system SHALL show the labels, choices and hints of the invoice number, provider country and invoice type fields in the user's chosen language.

#### Scenario: Spanish copy
- **WHEN** the language is Spanish and the gasto page is open
- **THEN** the labels and the two invoice type choices read in Spanish

#### Scenario: English copy
- **WHEN** the language is English
- **THEN** the same texts read in English
