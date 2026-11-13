# Spec Delta

## ADDED Requirements

### Requirement: Activity details can be edited
The system SHALL let the user edit the entity's activity code and activity type on the settings page as optional short text, SHALL send them with the other values when the form is saved, and SHALL send an emptied one as null.

#### Scenario: Prefilled form
- **WHEN** the settings page opens for an entity stored with activity code "A" and activity type "05"
- **THEN** those fields show "A" and "05", and for an entity without them they are blank

#### Scenario: Saving changes
- **WHEN** the user enters activity code "A" and activity type "05" and saves
- **THEN** the backend receives both values, the page shows that the entity was saved, and reopening the page shows them

#### Scenario: Clearing an activity field
- **WHEN** the user empties the activity type of an entity that has one and saves
- **THEN** the request sends a null activity type and it is empty afterwards

#### Scenario: Fields are optional
- **WHEN** the user saves an entity with both activity fields empty
- **THEN** the form is submitted and nothing is reported as missing

#### Scenario: Too long
- **WHEN** the backend responds 422 because an activity value exceeds 5 characters
- **THEN** the form stays open with the user's input intact and the rejection shown

#### Scenario: Spanish and English copy
- **WHEN** the language is Spanish or English and the settings page is open
- **THEN** the labels and hints of the activity fields read in that language
