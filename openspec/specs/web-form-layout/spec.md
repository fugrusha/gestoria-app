# web-form-layout Specification

## Purpose

Keeps the fields of the create and edit dialogs and of the create and edit form pages readable and usable in every state, so that focusing, filling or getting a message on one field never hides or covers another.

## Requirements

### Requirement: Active fields do not cover other fields
In every create and edit dialog and in every create and edit form page, a field in any state (resting, focused, filled, disabled, invalid) SHALL NOT overlap another field, its label, its hint or error message, or the form's action buttons, at any supported width.

#### Scenario: Focusing a field
- **WHEN** the user focuses a field in a create dialog or on a create page at desktop width
- **THEN** its label and outline stay inside its own cell and no other field is covered

#### Scenario: Hint or message wraps onto two lines
- **WHEN** a field's hint or validation message is longer than the field is wide, in either language
- **THEN** the field below it moves down to make room, or the text is fully shown in its own space, and no text overlaps another

#### Scenario: Phone width
- **WHEN** the form is shown below 600px, where the grid is one column
- **THEN** the same holds, and a dialog scrolls and a page scrolls instead of letting fields overlap

#### Scenario: Open select or autocomplete
- **WHEN** a select or the contact picker is open
- **THEN** its option panel is the only thing drawn over the form, and it closes without covering any field

#### Scenario: Action buttons on a page
- **WHEN** a form page is longer than the window
- **THEN** the Save and Cancel buttons are reachable by scrolling and never cover a field

### Requirement: Form layout is checked in a real browser
The project SHALL provide a way to check dialog and form-page layout in a real browser, because the unit-test environment has no layout engine.

#### Scenario: Browser tool available
- **WHEN** the app is running locally and a developer or agent starts a session in the repository
- **THEN** a browser-automation tool is configured for the project and can open the app, open a dialog or a form page and capture it
