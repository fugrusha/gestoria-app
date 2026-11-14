## MODIFIED Requirements

### Requirement: Incomes of the selected entity are listed
The system SHALL show the selected entity's incomes in a list with issue date, invoice number, client, category as its account code followed by its name, base amount, IVA amount, IRPF withholding amount and total, and SHALL show an empty state when there are none.

#### Scenario: List shown
- **WHEN** a user opens ingresos for an entity that has incomes
- **THEN** each income appears with its issue date, invoice number, client, category, base, IVA amount, withholding amount and total as returned by the backend

#### Scenario: Category shown as code and name
- **WHEN** an income has category 705 and the language is Spanish
- **THEN** its row shows 705 followed by "Prestación de servicios"

#### Scenario: No incomes yet
- **WHEN** the selected entity has no incomes
- **THEN** the list shows an empty state with a way to add the first one

#### Scenario: Loading
- **WHEN** the incomes are being fetched
- **THEN** a loading indicator is shown and neither an empty state nor amounts are shown

#### Scenario: Load failure
- **WHEN** the incomes cannot be loaded
- **THEN** the screen shows an error with a way to retry and does not present an empty list as if there were no data

### Requirement: Incomes can be created
The system SHALL let the user create an income with invoice number, issue date, client name, optional client tax id and description, category, base amount, IVA rate, IRPF withholding rate and operation type, and SHALL show the stored result in the list.

#### Scenario: Create with required fields
- **WHEN** the user fills invoice number, issue date, client and base amount and submits
- **THEN** the income is created with category 705 and the backend's defaults for IVA rate, withholding rate and operation type, and appears in the list with computed amounts

#### Scenario: Create with all fields
- **WHEN** the user also sets IVA rate 10, withholding rate 7, operation type exempt and category 7098
- **THEN** the created income is stored with those values and the list shows the backend's computed amounts

#### Scenario: Missing required input
- **WHEN** the user submits without an invoice number, issue date, client or base amount
- **THEN** the form is not submitted and indicates which fields are missing

#### Scenario: Backend rejects the data
- **WHEN** the backend responds 422 to a create or update
- **THEN** the form stays open with the user's input intact and the rejection is shown

### Requirement: A picked contact's defaults pre-fill the income
The system SHALL fill the IVA rate, operation type, IRPF withholding rate, description and category fields from the picked contact's defaults, only for the defaults the contact has, and SHALL leave the other fields as they were.

#### Scenario: Defaults filled and visible
- **WHEN** the user picks a contact with default IVA rate 0, operation type non-subject and IRPF withholding rate 0
- **THEN** those three fields show 0, non-subject and 0 before the user submits

#### Scenario: Default income category filled
- **WHEN** the user picks a contact whose default income category is 7098
- **THEN** the category field shows 7098 before the user submits

#### Scenario: Contact without defaults
- **WHEN** the user picks a contact that has no defaults
- **THEN** the IVA rate, operation type, IRPF withholding rate, description and category fields keep what they showed and, if empty, the backend's defaults apply on save

#### Scenario: Fields stay editable
- **WHEN** the user changes the pre-filled IVA rate before saving
- **THEN** the income is saved with the changed value, not the contact's default

#### Scenario: Link sent with the income
- **WHEN** the user saves an income after picking a contact
- **THEN** the request carries that contact's id along with the client values shown in the form

#### Scenario: Picking replaces earlier values
- **WHEN** the user picks one contact and then another
- **THEN** the client fields show the second contact's values and the link is to the second contact

## ADDED Requirements

### Requirement: The income category uses the backend's fixed choices
The system SHALL offer exactly the income categories the backend accepts, grouped under the headings 70, 74, 75 and 76 with the headings not selectable, SHALL preselect 705 when creating, and SHALL NOT allow a free-text value.

#### Scenario: Category choices
- **WHEN** the user opens the category input
- **THEN** it lists the backend's 9 income categories and nothing else, each as code and name, under the headings 70, 74, 75 and 76

#### Scenario: Preselected on create
- **WHEN** the user opens the create dialog
- **THEN** the category input shows 705

#### Scenario: Edit shows the stored category
- **WHEN** the user opens an existing income with category 740 for editing
- **THEN** the category input shows 740 and saving a change to it stores the new value

#### Scenario: Backend gains a category
- **WHEN** the backend's income categories change and the generated API types are regenerated
- **THEN** the input reflects the new set without a separate hand-maintained list

### Requirement: Income account names are available in Spanish and English
The system SHALL show every income account and group heading with its ContaSimple Spanish name when the language is Spanish and with an English name when it is English, and SHALL always show the numeric code.

#### Scenario: Spanish names
- **WHEN** the language is Spanish and the user opens the category input
- **THEN** account 7098 reads "7098. Otras prestaciones de servicios" and the group heading 74 reads "74. Subvenciones"

#### Scenario: English names
- **WHEN** the language is English and the user opens the category input
- **THEN** every account and heading shows an English name after its code, and no raw translation key appears
