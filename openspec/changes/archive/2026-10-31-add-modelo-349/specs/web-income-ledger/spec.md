# Spec Delta

## ADDED Requirements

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
