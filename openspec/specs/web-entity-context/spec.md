# web-entity-context Specification

## Purpose

Lets a user work on one of their legal entities at a time, switch between them from anywhere in the app, and create their first entity so a new account can start using the ledgers.

## Requirements

### Requirement: The app works on one selected legal entity
The system SHALL show the signed-in user's legal entities in a switcher available on every signed-in screen, and SHALL scope all entity-level screens (gastos, Modelo 130) to the selected entity.

#### Scenario: Entities are listed
- **WHEN** a signed-in user who owns two entities opens the app
- **THEN** the switcher offers both, and one is selected

#### Scenario: Switching changes the data shown
- **WHEN** the user selects a different entity while viewing gastos
- **THEN** the screen shows that entity's gastos and none of the previous entity's

#### Scenario: Only owned entities are offered
- **WHEN** the switcher is populated
- **THEN** it contains only entities returned by the backend for the signed-in user

### Requirement: The selected entity is remembered
The system SHALL restore the user's last selected entity after a reload, and SHALL fall back to an available entity when the remembered one no longer exists for them.

#### Scenario: Reload keeps the selection
- **WHEN** a user with two entities selects the second and reloads the page
- **THEN** the second entity is still selected

#### Scenario: Remembered entity unavailable
- **WHEN** the remembered entity is no longer returned for the user, or belongs to a previous account on the same browser
- **THEN** the app selects one of the user's current entities, or shows the empty state if there are none

### Requirement: A user with no entity can create one
The system SHALL show an empty state with a create-entity form when the signed-in user owns no legal entity, and SHALL select the new entity once it is created.

#### Scenario: Fresh account
- **WHEN** a newly registered user signs in
- **THEN** they are asked to create a legal entity and cannot reach gastos or reports until one exists

#### Scenario: Creating the first entity
- **WHEN** the user submits a valid name and NIF
- **THEN** the entity is created, selected, and the app's entity screens become available

#### Scenario: Optional fields and defaults
- **WHEN** the user submits only the required fields
- **THEN** the entity is created with the backend's defaults for IVA and IRPF regime

#### Scenario: Rejected entity data
- **WHEN** the backend rejects the submitted entity data
- **THEN** the form stays open with the rejection shown and no entity is selected

### Requirement: A user can add further entities
The system SHALL let a user with at least one entity create another from the switcher.

#### Scenario: Add a second entity
- **WHEN** a user with one entity creates another from the switcher
- **THEN** the new entity appears in the switcher and becomes the selected entity

### Requirement: An edited entity is updated everywhere without a reload
The system SHALL replace an entity in the user's loaded entity list when it is saved from the settings page, so every screen showing it uses the new values.

#### Scenario: Switcher shows the new name
- **WHEN** the user renames the selected entity and saves
- **THEN** the switcher shows the new name and NIF at once, and the entity stays selected

#### Scenario: Other entities unaffected
- **WHEN** the user edits one of two entities
- **THEN** the other entity's entry in the switcher is unchanged

### Requirement: A deleted entity leaves the list and the selection
The system SHALL remove a deleted entity from the user's entity list and from the remembered selection, and SHALL select one of the remaining entities or show the empty state when none remains.

#### Scenario: Deleting the selected entity
- **WHEN** the user deletes the selected entity and another one remains
- **THEN** the switcher no longer offers the deleted entity and another one is selected

#### Scenario: Reload after a delete
- **WHEN** the page is reloaded after the deletion
- **THEN** the deleted entity is not remembered, selected or offered

#### Scenario: Deleting the last entity
- **WHEN** the user deletes their only entity
- **THEN** the entity screens are unavailable and the create-your-first-entity state is shown
