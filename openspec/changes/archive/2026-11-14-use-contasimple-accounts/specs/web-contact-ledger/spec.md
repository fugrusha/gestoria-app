## MODIFIED Requirements

### Requirement: Contacts can be created
The system SHALL let the user create a contact with a name, optional tax id and country, and optional defaults for IVA rate, operation type, IRPF withholding rate, description, expense category, income category and deductible percentage, and SHALL show the stored result in the list.

#### Scenario: Create with name only
- **WHEN** the user fills only the name and submits
- **THEN** the contact is created with no tax id, country or defaults and appears in the list

#### Scenario: Create with defaults
- **WHEN** the user also sets country Germany, tax id DE123456789, IVA rate 0, operation type non-subject and IRPF withholding rate 0
- **THEN** the contact is stored with those values and appears in the list

#### Scenario: Create with account defaults
- **WHEN** the user also sets the default category 623 and the default income category 705
- **THEN** the contact is stored with both values

#### Scenario: Missing name
- **WHEN** the user submits without a name
- **THEN** the form is not submitted and indicates the name is missing

#### Scenario: Backend rejects the data
- **WHEN** the backend responds 422 to a create or update, such as for a tax id whose prefix does not match the country
- **THEN** the form stays open with the user's input intact and the rejection is shown

### Requirement: Contact defaults use the backend's fixed choices
The system SHALL offer exactly the operation types, expense categories and income categories the backend accepts and the countries of the fixed country list, SHALL show each account choice as code and name grouped under its non-selectable heading, SHALL NOT allow free-text values for them, and SHALL let each default be left empty.

#### Scenario: Choices
- **WHEN** the user opens the default category, default income category, default operation type or country input
- **THEN** each lists only the accepted values, with an empty choice meaning no default

#### Scenario: Account choices are separate
- **WHEN** the user opens the default category input and then the default income category input
- **THEN** the first lists the 32 gasto accounts and the second the 9 ingreso accounts, each grouped under its headings

#### Scenario: Prefix hint
- **WHEN** the user has chosen an EU country other than Spain
- **THEN** the tax id field tells them its VAT prefix, such as "Starts with DE" and, for Greece, "Starts with EL"

#### Scenario: Edit shows both account defaults
- **WHEN** the user opens a contact with default category 628 and default income category 740 for editing
- **THEN** the form shows 628 and 740
