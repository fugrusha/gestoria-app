# Spec Delta

## ADDED Requirements

### Requirement: Expenses record an optional provider invoice number
The system SHALL let an expense carry the provider's invoice number as text, trimmed of surrounding whitespace and at most 50 characters, SHALL return it on read, and SHALL accept an expense without one. The number is not unique and no report reads it.

#### Scenario: Number stored
- **WHEN** an expense is created with invoice number " INV-1407 "
- **THEN** the system returns invoice number "INV-1407"

#### Scenario: Number is optional
- **WHEN** an expense is created without an invoice number
- **THEN** it is stored and returned with a null invoice number

#### Scenario: Same number twice
- **WHEN** two expenses of the same entity are created with the same invoice number
- **THEN** the system accepts both

#### Scenario: Number cleared
- **WHEN** an expense is patched with a null invoice number
- **THEN** the stored number is cleared and the other fields are unchanged

#### Scenario: Blank number
- **WHEN** an expense is created or patched with an invoice number of only spaces
- **THEN** it is stored as empty and returned as null

#### Scenario: Number too long
- **WHEN** an expense is created or patched with an invoice number of more than 50 characters
- **THEN** the system responds 422 and stores nothing

#### Scenario: Existing expenses keep working
- **WHEN** expenses stored before invoice numbers existed are read
- **THEN** each is returned with a null invoice number and all its amounts unchanged

#### Scenario: Reports are unaffected
- **WHEN** an expense's invoice number is set or changed
- **THEN** no report total or computed amount changes

### Requirement: Expenses record an optional provider country
The system SHALL let an expense carry a provider country as an ISO 3166-1 alpha-2 code in upper case, SHALL return it on read, and SHALL accept an expense without one.

#### Scenario: Country stored
- **WHEN** an expense is created with provider country US
- **THEN** the system returns provider country US

#### Scenario: Country is optional
- **WHEN** an expense is created without a provider country
- **THEN** it is stored with no provider country and is returned with a null one

#### Scenario: Country cleared
- **WHEN** an expense is patched with a null provider country
- **THEN** the stored country is cleared

#### Scenario: Malformed country
- **WHEN** an expense is created or patched with a provider country that is not two upper-case letters, such as "us", "USA" or "1A"
- **THEN** the system responds 422 and stores nothing

#### Scenario: Existing expenses keep working
- **WHEN** expenses stored before provider countries existed are read
- **THEN** each is returned with a null provider country and all its amounts unchanged

#### Scenario: Reports are unaffected
- **WHEN** an expense's provider country is set or changed
- **THEN** no report total, Modelo 349 operator or computed amount changes

### Requirement: The provider VAT number matches the country of an EU provider
The system SHALL reject an expense whose provider country is an EU member state other than Spain and whose provider tax id begins with letters that are not that country's VAT prefix, judged on the values the expense would have after the request, and SHALL accept a missing tax id. Greece uses the prefix EL.

#### Scenario: Matching prefix
- **WHEN** an expense is created with provider country IE and provider tax id IE9740425P
- **THEN** the system accepts it

#### Scenario: Greek prefix
- **WHEN** an expense is created with provider country GR and provider tax id EL123456789
- **THEN** the system accepts it, and a provider tax id beginning GR is rejected with 422

#### Scenario: Mismatching prefix
- **WHEN** an expense is created with provider country DE and provider tax id FR12345678901
- **THEN** the system responds 422 and stores nothing

#### Scenario: Tax id without a prefix is not guessed
- **WHEN** an expense is created with provider country DE and provider tax id 123456789
- **THEN** the system accepts it as given and does not add a prefix

#### Scenario: Missing tax id allowed
- **WHEN** an expense is created with provider country DE and no provider tax id
- **THEN** the system accepts it

#### Scenario: Other countries are not checked
- **WHEN** an expense is created with provider country US or ES and any provider tax id
- **THEN** the system accepts it

#### Scenario: Patch judged against stored values
- **WHEN** an expense stored with provider country DE and provider tax id DE123456789 is patched with only a provider country of FR
- **THEN** the system responds 422 and the stored expense is unchanged

#### Scenario: Patch of the tax id judged against the stored country
- **WHEN** an expense stored with provider country DE is patched with only a provider tax id of FR12345678901
- **THEN** the system responds 422 and the stored expense is unchanged

### Requirement: Expenses carry an invoice type
The system SHALL record for each expense an invoice type of F1 (full invoice) or F2 (simplified invoice), defaulting to F1, SHALL return it on read, and SHALL reject any other value.

#### Scenario: Default is F1
- **WHEN** an expense is created without an invoice type
- **THEN** it is stored and returned as F1

#### Scenario: Simplified invoice
- **WHEN** an expense is created or patched with invoice type F2
- **THEN** the system stores and returns F2

#### Scenario: Unknown type
- **WHEN** an expense is created or patched with an invoice type outside F1 and F2, such as "R1" or "f1"
- **THEN** the system responds 422 and stores nothing

#### Scenario: Type cannot be cleared
- **WHEN** an expense is patched with a null invoice type
- **THEN** the system responds 422 and the stored type is unchanged

#### Scenario: Existing expenses keep working
- **WHEN** expenses stored before invoice types existed are read
- **THEN** each is returned as F1 and all its amounts unchanged

#### Scenario: Reports are unaffected
- **WHEN** an expense's invoice type is changed
- **THEN** no report total or computed amount changes
