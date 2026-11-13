# Spec Delta

## MODIFIED Requirements

### Requirement: Modelo 349 is reachable from the main navigation
The system SHALL offer a Modelo 349 link in the intra-EU operations group of the main navigation (headed "Operaciones intracomunitarias" in Spanish and "Intra-EU operations" in English) for signed-in users and SHALL serve the view at `/modelo-349` behind the same session and entity gate as the other Modelo views.

#### Scenario: Navigate to Modelo 349
- **WHEN** a signed-in user with a selected entity follows the Modelo 349 link
- **THEN** the view opens and the link is marked as the current page

#### Scenario: Grouped by tax
- **WHEN** a signed-in user looks at the main navigation
- **THEN** the Modelo 349 link is the only link under the intra-EU operations heading and appears in neither the IRPF nor the IVA group

#### Scenario: Signed out
- **WHEN** a visitor without a session opens `/modelo-349`
- **THEN** they are sent to the sign-in page
