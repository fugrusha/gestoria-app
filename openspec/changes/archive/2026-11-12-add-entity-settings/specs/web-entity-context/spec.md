# Spec Delta

## ADDED Requirements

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
