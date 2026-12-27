# AGENTS.md — frontend

Angular SPA with standalone components, signals, Signal Forms and Angular
Material, in feature folders (`auth`, `entities`, `expenses`, `incomes`,
`assets`, `contacts`, `bank-accounts`, `libro-registro`, `reports`) over a `core/` of shared pieces (token store, HTTP interceptor,
entity context, money and date helpers, i18n). Versions are pinned exactly in
`package.json`. The visual rules (tokens, shell, components, accessibility,
number and date formats) are in `DESIGN.md`; follow it rather than
restating it here. Project context, the tenancy rule and the commands for the whole repo are in `../AGENTS.md`; the API
the SPA talks to is described in `../backend/AGENTS.md`.

## Commands

Prefer `make web` and `make test-frontend` from the repo root. What they do not cover:

- Regenerate API types: `npm --prefix frontend run gen:api` from the repo root (backend must be running; commit
  the updated `src/app/api/schema.ts`; see `../AGENTS.md`, **Generated API types**)
- ESLint (`make lint-frontend`) covers TypeScript and templates, including
  template accessibility. The non-breaking spaces in strings, template literals
  and comments are deliberate, so do not replace them: the rule allows strings by
  default, the other two by options in `eslint.config.js`. An inline disable
  needs its reason after `--`

Tests are Vitest with HTTP mocked; no backend is needed.

## Language and design tokens

Spanish is the default UI language, English the
alternative, chosen per browser (`gestoria.locale` in `localStorage`, also sets
`<html lang>`). Every string is a flat key in `core/i18n-es.ts` (the reference)
and `core/i18n-en.ts` (typed against it, so a missing key fails the build).
Templates use the `t` pipe, code uses `I18n.t`; placeholders are `{{name}}` and
plurals are `key.one` / `key.other` picked by a numeric `count`. Validation and
HTTP errors are carried as keys and translated where shown, so
`httpErrorMessage` takes the `t` function. Fiscal terms (IVA, IRPF, Modelo,
casilla) stay Spanish in both languages. Colours come only from `--gs-*` tokens
in `styles.scss`, never hard-coded; they follow the OS light/dark scheme.

## Money, session and tenancy

**Money is a string end to end**: the UI never does arithmetic on
money (the one allowed operation is ordering two amounts exactly, via
`compareMoney` in `core/money.ts`, e.g. amortization not above cost) and always
sends strings (the generated request types allow
`number | string` — don't use `number`). Typed input goes through
`core/money.ts` (comma or dot accepted, digits kept as typed). Display
formats the backend's string, never through `Number`, so cents stay exact:
`formatMoney` / the `money` pipe group thousands and follow the language
(`1.234,56` in Spanish, `1,234.56` in English; `| money: true` adds the euro
sign), negatives use a true minus (U+2212), `formatAeat` writes `1618,51` for
copying into the Sede Electrónica, and `formatDate` shows ISO dates as
DD/MM/YYYY by string, with no time-zone shift.

**Session and tenancy**: the app-issued bearer token lives in `localStorage`
behind an interceptor; a 401 on any protected API call clears it and returns
to `/login`. Google Identity Services supplies a Google ID credential which
`AuthService` exchanges once at `/auth/google`; the browser never uses that
credential as its API token. Public `/auth/config` provides the Google web
client ID. The interceptor exempts only `/auth/google` and `/auth/config`.
Set `GOOGLE_CLIENT_ID` and authorize the app's exact JavaScript origin in
Google Cloud (for local development, `http://localhost:4200`); the backend
approved-email configuration remains the admission authority. `/register`
redirects to `/login`; there are no password forms.
Every entity screen sits under `EntityGate`, which only renders them once the
user's entity list has loaded and is non-empty; data is fetched with
`httpResource` keyed on the selected entity, which cancels a superseded
request. Isolation is still enforced by the backend (`get_owned_entity`);
the UI hides nothing it relies on.

## Ledger screens and forms

**Ledger screens are config over shared pieces**: `core/ledger-table.ts`
(`LedgerTable`) is the list screen every ledger shares — header with add
button, loading / error / not-found / empty / table states, filter, sortable
columns, and confirm-then-delete — driven by a column config (`text` or
`money` columns; money sorts numerically on the backend's string and is shown
formatted). `core/crud-data.ts` (`CrudData`) is the `/entities/{id}/<path>` CRUD
service a ledger extends with its path and types. A new ledger is a data
service, a column config and wording, and its own create/edit form: a dialog (contactos, bienes), which the list
page opens and reloads from when it saves, or a routed page (gastos, ingresos, next paragraph); the forms are
deliberately not abstracted. `LedgerTable` only emits `add` / `edit`. Its opt-in `urlState` input keeps the
filter and sort in the address (`q`, `sort`, `dir`; written with `replaceUrl` so typing fills no history, the
default sort writes nothing, an unknown column or direction reads as the default, `dir=none` is a cleared sort),
so a list reached again from a form shows as it was left. Ingresos and gastos turn it on; it injects the router
optionally, so the other lists and their specs need none. Its opt-in `copyable` input (default false) adds a
`content_copy` icon button between edit and delete, named with `ledger.copy` and the row label, and a `copy` output;
ingresos and gastos set it and navigate to `/nuevo` with `queryParams: { copy: row.id }` merged into the list's query
(contactos and bienes do not). `deleteErrors` maps an HTTP status to a
translation key shown when a delete fails with it (gastos use it for the 409 of a gasto that has an
asset). The create gasto form has an "amortized" choice that sends the nested `asset`; it is
offered only while the gasto is taxable, 100 % deductible and outside the amortization accounts (680-682), mirroring
the backend, and a linked asset's cost is read-only in the asset dialog. A spec that opens the asset dialog on a linked asset needs
`provideRouter([])`: its cost note links to gastos.

**Account pickers** (`core/accounts.ts`): gasto and ingreso accounts (see the backend's **Gasto and ingreso categories**) are
grouped under their first two digits (`groupAccounts`, the `accountLabel` pipe giving `623. Name`, and a typed copy of the
amortization set), with names as `category.<code>` / `category.group.<prefix>` keys in both catalogues. See
`openspec/changes/use-contasimple-accounts/`.

**Ledger form pages** (ingresos and gastos; `core/ledger-form-page.ts`, `core/ledger-form-frame.ts`,
`core/unsaved-changes.ts`): `/ingresos/nuevo`, `/ingresos/:id`, `/gastos/nuevo` and `/gastos/:id` (`nuevo` first) sit
under the gated children, each with the `unsavedChangesGuard` as `canDeactivate`. A ledger has two components:
`IncomeFormPage` / `ExpenseFormPage` is the route target and `IncomeForm` / `ExpenseForm` the form. The page loads the
row with `CrudData.item` (an `httpResource`, idle without an id; 404 and 422 mean not found, anything else is an error
with a retry), shows the states in `LedgerFormFrame` (back link, heading, the form projected) and renders the form only
once the row is there: `ready` needs a value, because a retry after a failed load puts the resource in `reloading`
with none. The form takes `entityId` and `income` / `expense` as inputs, so its model is a `linkedSignal` over them,
and emits `saved` / `cancelled`. The page logic that is the same for both lives in the base class `LedgerFormPage`,
not copied. A save returns to the list with `queryParamsHandling: 'preserve'`; Cancel and the back link are ordinary
navigations, so the guard asks "Leave without saving?" (`ConfirmDialog`, Cancel focused) when `hasChanges()` is true:
the Signal Form's `dirty()` or a picked contact. What the form filled in itself (the number suggestion, the category,
a legal mention, the start of depreciation) is not a change, and `dirty()` stays true once typed in even if the value
is retyped.

**Copying** an ingreso or gasto is the create route with `?copy=<id>`: `LedgerFormPage` reads `copy` into `copySource`
(empty reads as absent, ignored when there is an `:id`), `sourceId = id ?? copySource` is what a ledger's page passes to
`item(...)`, and `seed` is the loaded row when copying, so a copy shows the same loading, not-found (another entity's
row, a malformed id) and retry states as an edit page. `editing` and `row` stay edit-only: the form takes the source as
a second input, `copyOf`, and stays a create form (`editing()` false), so the number suggestion, the omitted optional
fields, the "amortized" choice (off, nothing of the source's asset read) and the `POST` all apply unchanged; only
`initial()` differs (an ingreso's number blank for the suggestion and its date today, a gasto's date today and its
provider invoice number blank; `issued_at` is never in the form). Today is `todayIso()` in `core/dates.ts`, the local
date, not `toISOString()`'s UTC one. `contactId` is a `linkedSignal` seeded from the source's `contact_id` while
`contactPicked` stays false, so an untouched copy has no unsaved changes. A copy's `copy` parameter is removed on every
way out (`onSaved`, `onCancelled` and the back and not-found links of `LedgerFormFrame` navigate with
`queryParams: { copy: null }` and `queryParamsHandling: 'merge'`; an entity switch goes to the bare list path), or the
list's next "Add", which preserves the query, would open a copy nobody asked for. The edit page's Copy button is emitted
by the form (`copyRequested`) and done by the page (`copyThis()`): it leaves the edit route, so the guard asks first
when there is typed input, and the copy is made from the stored row, not from what was typed. A spec that opens a copy
answers the source's `GET` with a plain `settle()`, not `whenStable()`, because the form it creates asks for the
contacts (and, for an ingreso, the number suggestion) straight away. See `openspec/changes/copy-ledger-entry/`. A `leaving` flag set by a save or an entity switch lets the guard through. The page is pinned to the
entity it was opened under: switching the selected entity does not reload the row under the new one, it returns to
the list (`replaceUrl`, no confirmation, the typed input is dropped on purpose). Closing the tab is not intercepted
and there are no drafts. The form specs (`*-form.spec.ts`) drive the form with `setInput`; the page specs
(`*-form-page.spec.ts`) run a real router with the guard and the real list, whose `GET` must be answered.

**Invoice actions on the ingreso edit page** (the backend's **Invoices**): on the edit page only, a PDF button (fetched as a blob
through the interceptor, opened by `OPEN_BLOB` in `core/open-blob.ts`) and "Mark as issued" (plain confirmation, then an
"Issued on" badge and a notice) are disabled while the form differs from the saved income. The notes get a suggested English
legal mention (`incomes/legal-mention.ts`: non-subject to an EU business, non-subject to a non-EU one, exempt; sources in
`ai-docs/invoice-legal-research.md`, several points there are unverified) on the create page and when the
operation type, country or tax id changes, replacing notes only while they are empty or still the previous
suggestion. The gasto create form always sends `invoice_type` and sends the number and country only when filled; picking
a contact fills the country. See `openspec/changes/add-invoice-pdf/`.

**Issued invoices and rectificativas** (the backend's section of that name): on an issued ingreso every control but the account
is disabled (`LOCKED_FIELDS`, add a new field there) and a save sends only `category`; the list offers no delete
(`LedgerTable`'s `deletable`). "Create rectificativa" opens `/ingresos/nuevo?copy=<id>&rectify=1`: a copy that starts as the full
cancellation (negated amounts, the original's rate, not today's), has no contact picker and takes a type and a reason. Only a
rectificativa accepts a leading minus (`parseSignedInput`). `rectify` leaves the address with `copy`.

**Foreign currency on the ingreso form** (`incomes/income-form`, `core/exchange-rates.ts`, `parseRateInput` in `core/money.ts`):
a currency select (`CURRENCY_LABELS`, from the generated `currencyValues`) replaces the base amount field, for a foreign
currency, by the original amount, a rate, a rate date, a read-only source and a read-only euro base. `currency`,
`originalAmount`, `rate` and `rateDate` are in the Signal Form model, so validation (each rule applies only to the fields
the chosen currency shows) and `dirty()` work as for any field; what the form fills in itself (the looked-up rate, the
rate date following the issue date) is not `dirty()`, so only the currency chosen and what is typed count as unsaved
changes, and an untouched copy asks nothing. The rate date follows the issue date until it is edited. The rate is looked
up (`ExchangeRates.lookup`) only for a foreign currency while it has not been typed (typing it, or a stored manual rate,
makes the source manual and stops all lookups), and an income opened for editing keeps its stored rate: nothing is looked up
until the currency or the rate date is changed. The looked-up rate fills the field (a comma in Spanish; `''` while loading and
when the lookup fails, so no other date's rate lingers); a 404 and any other failure have their own message and the field
stays editable. The euro base is the backend's `ExchangeRates.convert` answer for a valid amount and rate, never computed
here, and the saved `exchange_rate_date` is the observation date the ECB answered (the rate date field is the date asked for;
a Saturday is saved as the Friday, and the form says so). A foreign income sends the five fields and no `base_amount`; a euro
one sends its base as before (no `currency` on create, which the backend defaults, and on edit only when going back to euro
from a foreign currency, which clears the foreign fields). A copy keeps the currency and original amount and not the rate,
which is looked up for today. The lookup and the conversion take **primitive** getters (`computed` strings), not one object:
a resource asks again whenever its request changes by identity, so an object rebuilt on every keystroke repeated the
request. A spec that picks a foreign currency (or opens a USD income or copy) must answer `GET /exchange-rates?...` and
`GET /exchange-rates/convert?...` before `whenStable()` (the form specs' `open` takes an `afterAccounts` hook for it, the
page specs answer them by hand), and a request that was superseded but never matched still fails `verify()`, so answer each
one. Type a value that starts a request with `manualChangeDetection` and `typeText` (one input event), not `setValue`, which
sends an event per character and so a request per character.

**USD service gastos** and **Importing a gasto from a PDF**: their rules are in `src/app/expenses/AGENTS.md`. Read that file
before changing `expenses/`, `ExchangeRates` or the `import.*` wording.

**Entity settings** (`entities/entity-settings`, route `ajustes` under `EntityGate`, reached from the Settings
item of the entity switcher menu, not the main nav): a Signal Form over the selected entity, refilled
(`linkedSignal`) whenever the selection changes or a save replaces the entity. It sends every field, an
emptied optional one as `null` (the two activity fields among them), never the regimes; name and NIF are rejected when blank (`required` alone lets
spaces through). `EntityContext` has `update(id, changes)` (replaces the entity in its list, like `create`
appends, so the switcher changes without a reload), `delete(id)` (removes it; `selected` falls back to the first
entity left, an empty list shows the first-entity state, and the effect forgets the remembered id) and
`summary(id)`. `DeleteEntityDialog` fetches the summary each time it opens, states the five counts (incomes, gastos, bienes, contactos, bank accounts), and enables
Delete only when the typed text, trimmed, equals the entity's name exactly (case counts) and the counts have
loaded. The name field takes the initial focus (plain confirmations focus Cancel, see `DESIGN.md`) since typing
is the safeguard. A failed delete keeps the dialog open; after a successful one the page navigates to `/gastos`. A spec that opens the
dialog must answer `GET /entities/{id}/summary`.

**Contacts screen and picker**: `contacts/` is a `ContactsData` (`CrudData`), a
`ContactList` over `LedgerTable` (the delete message is built from the row's
`income_count` / `expense_count` and passed to `LedgerTable`) and a
`ContactDialog` for the identity and the optional defaults. `ContactPicker` is
an autocomplete shown in the income and expense *create* forms only: it
reports the choice and each form decides which fields to fill (identity is
replaced; a default is written only where the contact has one). It keeps the
chosen id apart from the form model and sends it as `contact_id`; emptying the
box drops the link and keeps the filled values. Edit pages show no picker and
never resend `contact_id`. A spec that opens a create form must answer the
picker's `GET .../contacts` and, for an income, `GET .../incomes/next-number`, and every income form, create or edit, also
`GET .../bank-accounts` (see `open`, `answerAccounts` in the form specs and `answerCreate`, `answerItem` in the page specs),
or `whenStable()` waits on it forever; the income specs pin the date so
"the current year" does not depend on when they run.

**Bank accounts screen and the payment field**: `bank-accounts/` is a `BankAccountsData` (`CrudData`), a `BankAccountList`
over `LedgerTable` (route `/cuentas`, "Cuentas bancarias" in the Libros nav group; the IBAN shown through `formatIban` in
`core/iban.ts`, the filter matching it grouped or compact, `LedgerTable`'s `feminine` input choosing the feminine Spanish
wording of two messages) and a `BankAccountDialog` (the IBAN is sent as typed, the backend normalises and checks it: 409 is
the duplicate message and 422 the invalid one, with the input kept). The income form has a "payment account" select over
`BankAccountsData.list`, kept apart from the Signal Form model like `contactId`: a `linkedSignal` seeded from the income being
edited or copied (`''` is "none" on purpose), `undefined` on a new income, where exactly one account is preselected and that
preselection is not an unsaved change while picking is. The chosen IBAN that matches no account (deleted or changed since) is
its own option, the form still saves when the accounts request fails, and the edit page sends `payment_iban: null` to clear it.
The select is also part of what disables the PDF and "Mark as issued" on an unsaved edit page.

## Report views

`reports/` has one view per model over `ReportsData`
(`httpResource`, keyed on entity and period) and a `PeriodSelector`
(`[showQuarter]="false"` for the year-only 390). The 303 and 390 share
`IvaSummary`: devengado always shows fixed 4 %, 10 % and 21 % rows (0.00 /
0.00 when the backend returned no line, matched by value so `"21.00"` is the
21 % row) plus a row per other rate; soportado is one base and cuota pair,
not by rate, as on the form. These zeros exist only once the report has
loaded; while loading or failed no table is rendered. The resultado's "to pay" /
"to offset" label comes from its sign (`isNegative`, since `compareMoney`
takes unsigned input); the value shown is always the backend's amount, only formatted. The
303 does not carry negative results forward, and the views say so.

**Casillas in the report views** (`reports/casillas.ts`, `reports/casilla.ts`): beside each figure whose AEAT casilla
`ai-docs/casilla-research.md` marks verified, the 130, 303 and 390 views show `[NN]` as visible text (the `Casilla`
component: monospace `.casilla`, a visually hidden "Casilla NN" before it, no tooltip), and a figure without a
verified casilla shows none. The mapping is data, one constant per model (`M130_CASILLAS` by backend field,
`M303_CASILLAS` and `M390_CASILLAS` for `IvaSummary`'s optional `casillas` input, rates matched by value), so a
number that changes next year is an edit there; the 303 and the 390 number differently and must not share one (a
spec checks it), and the 390 shows only 47 and 86. The 130 notes say 05 is recomputed, 07 is not the final 19 and
13, 15, 16 and 18 are not applied. The known gap: the app computes no self-assessed IVA for reverse-charge
purchases, so the 303 and 390 show a note when `inversion_sujeto_pasivo_gastos` is not 0.00: the Sede's 27 and 45
(47 in the 390) will be higher by that amount, and the resultado is unaffected. See `openspec/changes/add-casilla-column/`.

The 349 view (`modelo-349-view`) is a table of operators from the backend
(country code and name, VAT number in `.mono`, name, key S or I, base) with the
backend's total and operator count of each key (`totales`, two footer rows, never added together); each row has copy buttons for the VAT
number and the base (`formatAeat`, so `1500,00`). Incomes and gastos the backend could not
place appear in one "to review" notice with a sentence per reason
(`m349.reason.<reason>` for an income, `m349.reasonExpense.<reason>` for a gasto, chosen by `source`), and an operator with `revisar: true` keeps its row with
a warning. The income form has an optional client-country select (EU members
first, then the rest, names from `Intl.DisplayNames` via `core/countries.ts`) and
hints the VAT prefix of an EU country other than Spain; `EU_VAT_PREFIX` in
`core/countries.ts` mirrors `backend/app/core/eu.py`, and both are tested against the same
explicit 27-row table, so change them together.

## Libro registro views

**Export** (`libro-registro/`; the backend's **Libro registro export**): the view (`LibroRegistroData`, an `httpResource` keyed on
entity and period, plus a blob request that reads the name from `Content-Disposition`) shows the counts and the two sets of
figures as the backend returns them, lists the review items with a sentence per reason (`libro.reason.<reason>`, one per backend
reason, checked against the generated `libroReviewReasonValues`) and downloads through the interceptor and the injectable
`SAVE_BLOB` (`core/save-blob.ts`). It sits under its own "Exportar" nav group; a spec that opens it must answer the preview GET
and `provideRouter([])`.

**Import** (`libro-registro/libro-registro-import-view`, route `/importar` under the "Exportar" nav group,
`LibroRegistroImportData`; the backend's **Libro registro import**): an `httpResource` POST of the chosen file for the dry run,
`save()` for the real one. It shows the report as returned, with a sentence per reason in `libro.import.reason.<reason>` (a spec
checks both lists against the generated ones); changing the file or the entity drops the report, and a spec that opens it must
provide the auth interceptor and `provideRouter([])`.

## Testing

Specs pin the language to English with
`localStorage.setItem(LOCALE_KEY, 'en')` in `beforeEach` (after
`localStorage.clear()`), so assertions read the English copy and formats
(`1,234.50`, `31/03/2026`). A Spanish test removes that key (or calls
`TestBed.inject(I18n).use('es')`) and asserts the Spanish copy and formats
(expenses, assets, contacts, sign-in, the four Modelo views, the period selector and the
income form's country field have one; add one when you add a screen). `core/i18n-keys.spec.ts` reads the sources and
fails on a key used but absent from the catalogue (a typo would otherwise
render as the raw key), on a catalogue key nothing uses, and on a plural
without both forms (so never end a key in `.one` or `.other` unless it is a plural,
and don't name a key namespace after a template variable such as `country`, whose
`"country.code"` would read as a key); build keys with a literal prefix (`'m303.result.' + x`,
`` `m130.${field}` ``) so it can see them. Keep non-breaking spaces in mind
when matching Spanish text (`21 %`, `1.618,51 €`).

**Testing gotcha**: `fixture.whenStable()` waits for pending HTTP, so a test
that awaits it (or a Material harness call, which stabilises implicitly)
while a request is outstanding hangs. Flush first, or settle with a
`setTimeout` plus `TestBed.tick()`, or wrap the harness call in
`manualChangeDetection`. Material animations are disabled in dialog tests
via `MATERIAL_ANIMATIONS`. A guard's confirmation keeps the navigation pending, and a harness call (`getAllHarnesses`
included) waits for pending navigations and requests, so a spec of the unsaved-changes guard reads and presses that
dialog through the DOM (`mat-dialog-container`) and checks for a dialog the same way. A router harness that
navigates by hand never calls `setUpLocationChangeListener()`, so a back-button spec calls it first.
