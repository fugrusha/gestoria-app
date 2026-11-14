## MODIFIED Requirements

### Requirement: A contact can carry default values for entries
The system SHALL let a contact optionally store a default IVA rate, operation type, IRPF withholding rate, description, expense category, income category and deductible percentage, and SHALL treat a null default as no preference.

#### Scenario: Defaults stored as given
- **WHEN** a contact is created with default IVA rate 0, operation type non-subject and IRPF withholding rate 0
- **THEN** the system returns those values unchanged

#### Scenario: No default means no preference
- **WHEN** a contact is created without a default IVA rate
- **THEN** it is returned with a null default IVA rate and no rate is assumed

#### Scenario: Category uses the fixed picklist
- **WHEN** a contact is created or patched with a default category outside the gasto accounts
- **THEN** the system responds 422 and stores nothing

#### Scenario: Income category uses the fixed picklist
- **WHEN** a contact is created or patched with a default income category outside the ingreso accounts
- **THEN** the system responds 422 and stores nothing

#### Scenario: Both account defaults stored
- **WHEN** a contact is created with default category 623 and default income category 705
- **THEN** the system returns both values unchanged

#### Scenario: No income category by default
- **WHEN** a contact is created without a default income category
- **THEN** it is returned with a null default income category and no account is assumed

#### Scenario: Operation type uses the fixed choices
- **WHEN** a contact is created or patched with a default operation type outside the IVA operation types
- **THEN** the system responds 422 and stores nothing

#### Scenario: Percentage out of range
- **WHEN** a contact is created or patched with a default IVA rate, IRPF rate or deductible percentage below 0 or above 100
- **THEN** the system responds 422 and stores nothing
