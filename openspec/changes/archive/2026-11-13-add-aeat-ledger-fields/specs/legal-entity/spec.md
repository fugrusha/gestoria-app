# Spec Delta

## ADDED Requirements

### Requirement: An entity stores optional activity details
The system SHALL let a legal entity carry an activity code and an activity type, each short text of at most 5 characters, optional and empty by default, SHALL return them on read, and SHALL read nothing from them for any report.

#### Scenario: Created without activity details
- **WHEN** an entity is created with only a name and NIF
- **THEN** it is stored and returned with both activity details empty

#### Scenario: Activity details set
- **WHEN** an entity is created or updated with activity code " A " and activity type "05"
- **THEN** they are stored after trimming surrounding whitespace and returned as "A" and "05"

#### Scenario: Clearing an activity detail
- **WHEN** an update sends the activity type as null
- **THEN** it is empty afterwards and the other fields are unchanged

#### Scenario: Blank value
- **WHEN** an entity is updated with an activity code of only spaces
- **THEN** it is stored as empty and returned as null

#### Scenario: Value too long
- **WHEN** an entity is created or updated with an activity code or type of more than 5 characters
- **THEN** the system responds 422 and stores nothing

#### Scenario: Partial update
- **WHEN** an update sends only the activity code
- **THEN** only the activity code changes

#### Scenario: Existing entities keep working
- **WHEN** entities stored before activity details existed are read
- **THEN** each is returned with both activity details empty and every other value unchanged

#### Scenario: Reports are unaffected
- **WHEN** an entity's activity details are set or changed
- **THEN** no report total or computed amount changes
