## ADDED Requirements

### Requirement: Verified casillas are shown beside their figures
The system SHALL show AEAT's casilla numbers beside the Modelo 303 figures whose casilla is verified: base and cuota of the devengado rows at 0 % (150, 152), 4 % (1, 3), 5 % (154, 155), 10 % (4, 6) and 21 % (7, 9), the total devengado (27), the soportado base and cuota (28, 29), the total cuota a deducir (45, beside the same cuota), the reverse-charge incomes (122) and the resultado (71). A figure with no verified casilla SHALL show none.

#### Scenario: Fixed rate rows
- **WHEN** the figures are shown
- **THEN** the 21 % row shows casilla 7 beside its base and 9 beside its cuota, even when the backend returned no 21 % line and the row shows 0.00

#### Scenario: Other rates
- **WHEN** the backend returns a devengado line at 5 %
- **THEN** its base shows casilla 154 and its cuota casilla 155, and a line at any rate without a verified casilla, such as 2 %, shows none

#### Scenario: Totals and result
- **WHEN** the figures are shown
- **THEN** the total devengado shows casilla 27, the soportado row shows casilla 28 beside its base and casillas 29 and 45 beside its cuota (the app computes no other deduction, so the two are equal), and the resultado shows casilla 71

#### Scenario: Figures without a casilla
- **WHEN** the figures are shown
- **THEN** exempt operations, non-subject operations and reverse-charge gastos show no casilla, and reverse-charge incomes show casilla 122

#### Scenario: Readable and copyable
- **WHEN** a casilla is shown
- **THEN** it is text, not colour or a tooltip, and is announced with the figure it belongs to

#### Scenario: No casilla while loading or failed
- **WHEN** the figures are loading or failed to load
- **THEN** no casilla is shown

### Requirement: The view states when reverse-charge purchases make casillas 27 and 45 differ
The system SHALL show a note, whenever the backend reports reverse-charge gastos other than 0.00, that the app does not self-assess IVA on them, so casillas 27 and 45 in the Sede will be higher than shown by the same amount and the resultado is unaffected.

#### Scenario: Reverse-charge gasto present
- **WHEN** the backend returns a reverse-charge gastos figure of 400.00
- **THEN** the note is shown beside the totals

#### Scenario: None present
- **WHEN** the backend returns a reverse-charge gastos figure of 0.00
- **THEN** the note is not shown

#### Scenario: Not a client-side calculation
- **WHEN** the note is shown
- **THEN** it states no amount computed in the browser
