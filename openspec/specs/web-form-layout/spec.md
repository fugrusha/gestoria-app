# web-form-layout Specification

## Purpose

Keeps the fields of the create and edit dialogs readable and usable in every state, so that focusing, filling or getting a message on one field never hides or covers another.

## Requirements

### Requirement: Active fields do not cover other fields
In every create and edit dialog, a field in any state (resting, focused, filled, disabled, invalid) SHALL NOT overlap another field, its label, its hint or error message, or the dialog's action buttons, at any supported width.

#### Scenario: Focusing a field
- **WHEN** the user focuses a field in a create dialog at desktop width
- **THEN** its label and outline stay inside its own cell and no other field is covered

#### Scenario: Hint or message wraps onto two lines
- **WHEN** a field's hint or validation message is longer than the field is wide, in either language
- **THEN** the field below it moves down to make room, or the text is fully shown in its own space, and no text overlaps another

#### Scenario: Phone width
- **WHEN** the dialog is shown below 600px, where the grid is one column
- **THEN** the same holds and the dialog scrolls instead of letting fields overlap

#### Scenario: Open select or autocomplete
- **WHEN** a select or the contact picker is open
- **THEN** its option panel is the only thing drawn over the form, and it closes without covering any field

### Requirement: Dialog layout is checked in a real browser
The project SHALL provide a way to check dialog layout in a real browser, because the unit-test environment has no layout engine.

#### Scenario: Browser tool available
- **WHEN** the app is running locally and a developer or agent starts a session in the repository
- **THEN** a browser-automation tool is configured for the project and can open the app, open a dialog and capture it
