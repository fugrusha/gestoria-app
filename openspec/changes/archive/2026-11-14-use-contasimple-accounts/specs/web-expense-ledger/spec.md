## MODIFIED Requirements

### Requirement: Gastos of the selected entity are listed
The system SHALL show the selected entity's gastos in a list with date, provider, category as its account code followed by its name, base amount, IVA amount and total, and SHALL show an empty state when there are none.

#### Scenario: List shown
- **WHEN** a user opens gastos for an entity that has expenses
- **THEN** each expense appears with its date, provider, category, base, IVA amount and total as returned by the backend

#### Scenario: Category shown as code and name
- **WHEN** a gasto has category 6294 and the language is Spanish
- **THEN** its row shows 6294 followed by "Material Informático"

#### Scenario: No gastos yet
- **WHEN** the selected entity has no expenses
- **THEN** the list shows an empty state with a way to add the first one

#### Scenario: Load failure
- **WHEN** the gastos cannot be loaded
- **THEN** the screen shows an error and does not present an empty list as if there were no data

### Requirement: Category and operation type use the backend's fixed choices
The system SHALL offer exactly the expense categories and operation types the backend accepts, SHALL show the categories grouped under their two-digit account group headings with the headings not selectable, and SHALL NOT allow free-text values for either.

#### Scenario: Category choices
- **WHEN** the user opens the category input
- **THEN** it lists the backend's 32 expense categories and nothing else, each as code and name

#### Scenario: Grouped under headings
- **WHEN** the user opens the category input
- **THEN** the accounts appear under the headings 60, 62, 63, 64, 66 and 68, in code order, and a heading cannot be chosen

#### Scenario: Backend gains a category
- **WHEN** the backend's expense categories change and the generated API types are regenerated
- **THEN** the category input reflects the new set without a separate hand-maintained list

### Requirement: The amortization choice is offered only for purchases that qualify
The system SHALL offer the amortized choice only while the gasto is taxable, 100 % deductible and outside the amortization accounts 680, 681 and 682, and SHALL explain what to do with a purchase whose IVA is not fully deductible.

#### Scenario: Qualifying gasto
- **WHEN** the gasto is taxable, 100 % deductible and in category 6293
- **THEN** the amortized choice is available

#### Scenario: Partly deductible
- **WHEN** the user sets the deductible percentage to 50
- **THEN** the amortized choice is unavailable and a note says that a purchase whose IVA is not deductible, for example because it is also used privately at the same time, is entered in bienes with its cost including IVA

#### Scenario: Choice dropped when the gasto stops qualifying
- **WHEN** the user has chosen that the purchase is amortized and then changes the operation type to exempt
- **THEN** the choice is cleared and the request carries no asset details

#### Scenario: Amortizaciones category
- **WHEN** the user picks an amortization account, category 680, 681 or 682
- **THEN** the amortized choice is unavailable

#### Scenario: Choice dropped when the category becomes an amortization account
- **WHEN** the user has chosen that the purchase is amortized and then changes the category to 681
- **THEN** the choice is cleared and the request carries no asset details

## ADDED Requirements

### Requirement: Account names are available in Spanish and English
The system SHALL show every gasto account and every group heading with its ContaSimple Spanish name when the language is Spanish and with an English name when it is English, and SHALL always show the numeric code.

#### Scenario: Spanish names
- **WHEN** the language is Spanish and the user opens the category input
- **THEN** account 623 reads "623. Servicios de profesionales independientes" and the group heading 62 reads "62. Servicios exteriores"

#### Scenario: English names
- **WHEN** the language is English and the user opens the category input
- **THEN** every account and heading shows an English name after its code, and no raw translation key appears
