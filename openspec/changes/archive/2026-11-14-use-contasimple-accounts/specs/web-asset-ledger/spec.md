## MODIFIED Requirements

### Requirement: The screen states how assets are used
The system SHALL tell the user on the assets screen that the annual amortization of these assets counts in Modelo 130, that the same depreciation should not also be entered as a gasto, and that the purchase of an asset is entered as a gasto with its amortization so that its IVA reaches Modelo 303.

#### Scenario: Note shown
- **WHEN** a user opens bienes, whether or not the entity has assets
- **THEN** a note states that these amortizations are included in Modelo 130 and should not be duplicated as gastos in the amortization accounts 680, 681 and 682

#### Scenario: Purchase note shown
- **WHEN** a user opens bienes, whether or not the entity has assets
- **THEN** the note also states that an asset entered here on its own carries no IVA into Modelo 303, and that a purchase with deductible IVA is entered in gastos as amortized
