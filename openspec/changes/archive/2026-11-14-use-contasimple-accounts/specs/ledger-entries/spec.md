## MODIFIED Requirements

### Requirement: Expenses use a fixed category picklist
The system SHALL accept for an expense category only the 32 ContaSimple gasto accounts, 600, 602, 607, 621, 622, 623, 6231, 624, 625, 626, 627, 628, 629, 6291, 6292, 6293, 6294, 6295, 6297, 631, 640, 641, 642, 6421, 6422, 649, 660, 662, 663, 680, 681 and 682, and SHALL reject any other value, including the previous category names.

#### Scenario: Unknown category
- **WHEN** an expense is created with a category outside the picklist
- **THEN** the system responds 422 and stores nothing

#### Scenario: Account accepted
- **WHEN** an expense is created with category 6294
- **THEN** it is stored and returned with category 6294

#### Scenario: Previous category name rejected
- **WHEN** an expense is created with category material_oficina
- **THEN** the system responds 422 and stores nothing

## ADDED Requirements

### Requirement: Incomes carry an income account
The system SHALL record for each income one of the 9 ContaSimple ingreso accounts, 700, 705, 7098, 7099, 740, 746, 747, 752 and 769, defaulting to 705 when none is given, and SHALL reject any other value.

#### Scenario: Default account
- **WHEN** an income is created without a category
- **THEN** it is stored and returned with category 705

#### Scenario: Account stored as given
- **WHEN** an income is created with category 740
- **THEN** it is returned with category 740

#### Scenario: Unknown account
- **WHEN** an income is created or patched with a category outside the ingreso accounts
- **THEN** the system responds 422 and stores nothing

#### Scenario: A gasto account is not an income account
- **WHEN** an income is created with category 623
- **THEN** the system responds 422 and stores nothing

#### Scenario: Patch keeps or changes the account
- **WHEN** an income with category 705 is patched with category 7098, and later patched without a category
- **THEN** it has category 7098 after the first patch and still 7098 after the second

#### Scenario: No effect on figures
- **WHEN** two incomes differ only in category
- **THEN** every IVA, IRPF and Modelo figure computed from them is the same
