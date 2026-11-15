## ADDED Requirements

### Requirement: Only verified Modelo 390 casillas are shown, never the Modelo 303's
The system SHALL show casilla 47 beside the total devengado and casilla 86 beside the resultado, and SHALL show no casilla beside any other Modelo 390 figure, including the rate rows, the soportado figures, the non-taxable operation figures and the quarterly results. It SHALL NOT show a Modelo 303 casilla number anywhere in this view.

#### Scenario: Verified casillas
- **WHEN** the annual figures are shown
- **THEN** the total devengado shows casilla 47 and the resultado shows casilla 86

#### Scenario: Rate rows without a casilla
- **WHEN** the annual figures are shown
- **THEN** the 4 %, 10 % and 21 % rows show no casilla, although the Modelo 303 view shows one for the same rows

#### Scenario: Readable and copyable
- **WHEN** a casilla is shown
- **THEN** it is text, not colour or a tooltip, and is announced with the figure it belongs to

#### Scenario: No casilla while loading or failed
- **WHEN** the figures are loading or failed to load
- **THEN** no casilla is shown

### Requirement: The view states when casilla 86 differs from the resultado
The system SHALL state that casilla 86 also takes into account compensation from the previous year (casilla 85), customs IVA (659) and the art. 80.Cinco.5ª regularisation (658), none of which is computed, and that the resultado shown is the sum of the four quarters' Modelo 303 results.

#### Scenario: Note on casilla 86
- **WHEN** any Modelo 390 is shown
- **THEN** the view says the resultado equals casilla 86 only when there is no compensation from the previous year, no customs IVA and no art. 80.Cinco.5ª regularisation

#### Scenario: Note on reverse-charge purchases
- **WHEN** the backend returns a reverse-charge gastos figure other than 0.00
- **THEN** the view says the total devengado of casilla 47 does not include IVA self-assessed on those purchases, so the Sede's figure will be higher by that amount
