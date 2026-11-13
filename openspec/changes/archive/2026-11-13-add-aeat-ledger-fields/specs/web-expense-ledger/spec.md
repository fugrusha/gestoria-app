# Spec Delta

## ADDED Requirements

### Requirement: A gasto records its provider invoice number, country and invoice type
The system SHALL let the user enter, when creating or editing a gasto, the provider's invoice number as optional text, the provider country chosen from a list with the EU member states first, and the invoice type chosen from full invoice (F1) or simplified invoice (F2), and SHALL show the stored values when the gasto is opened for editing.

#### Scenario: Create with the new fields
- **WHEN** the user fills the required fields, invoice number "INV-1407", provider country Ireland and invoice type F2, and submits
- **THEN** the request carries invoice number "INV-1407", provider country "IE" and invoice type "F2", and the gasto is created

#### Scenario: Create without them
- **WHEN** the user creates a gasto without touching the invoice number, country or invoice type
- **THEN** the request carries no invoice number or country, and the invoice type is the backend's default F1

#### Scenario: Invoice type is preselected
- **WHEN** the create gasto dialog opens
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
- **THEN** the dialog stays open with the user's input intact and the rejection is shown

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
- **WHEN** the language is Spanish and the gasto dialog is open
- **THEN** the labels and the two invoice type choices read in Spanish

#### Scenario: English copy
- **WHEN** the language is English
- **THEN** the same texts read in English
