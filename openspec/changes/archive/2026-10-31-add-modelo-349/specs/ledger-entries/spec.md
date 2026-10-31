# Spec Delta

## ADDED Requirements

### Requirement: Incomes record an optional client country
The system SHALL let an income carry a client country as an ISO 3166-1 alpha-2 code in upper case, SHALL return it on read, and SHALL accept an income without one.

#### Scenario: Country stored
- **WHEN** an income is created with client country DE
- **THEN** the system returns client country DE

#### Scenario: Country is optional
- **WHEN** an income is created without a client country
- **THEN** it is stored with no client country and is returned with a null one

#### Scenario: Existing incomes keep working
- **WHEN** incomes stored before client countries existed are read
- **THEN** each is returned with a null client country and all its amounts unchanged

#### Scenario: Country cleared
- **WHEN** an income is patched with a null client country
- **THEN** the stored country is cleared

#### Scenario: Malformed country
- **WHEN** an income is created or patched with a client country that is not two upper-case letters, such as "de", "DEU" or "1A"
- **THEN** the system responds 422 and stores nothing

### Requirement: The client VAT number matches the country of an EU client
The system SHALL reject an income whose client country is an EU member state other than Spain and whose client tax id begins with letters that are not that country's VAT prefix, judged on the values the income would have after the request, and SHALL accept a missing tax id. Greece uses the prefix EL.

#### Scenario: Matching prefix
- **WHEN** an income is created with client country FR and tax id FR12345678901
- **THEN** the system accepts it

#### Scenario: Greek prefix
- **WHEN** an income is created with client country GR and tax id EL123456789
- **THEN** the system accepts it, and a tax id beginning GR is rejected with 422

#### Scenario: Mismatching prefix
- **WHEN** an income is created with client country DE and tax id FR12345678901
- **THEN** the system responds 422 and stores nothing

#### Scenario: Tax id without a prefix is not guessed
- **WHEN** an income is created with client country DE and tax id 123456789
- **THEN** the system accepts it as given and does not add a prefix

#### Scenario: Missing tax id allowed
- **WHEN** an income is created with client country DE and no tax id
- **THEN** the system accepts it

#### Scenario: Other countries are not checked
- **WHEN** an income is created with client country US or ES and any tax id
- **THEN** the system accepts it

#### Scenario: Patch judged against stored values
- **WHEN** an income stored with client country DE and tax id DE123456789 is patched with only a client country of FR
- **THEN** the system responds 422 and the stored income is unchanged
