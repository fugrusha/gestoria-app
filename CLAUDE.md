# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Gestoria App replaces ContaSimple for managing a Spanish autónomo's accounting
(invoices, gastos, AEAT quarterly/annual filing prep). It's an invite-only
personal tool, not a public product — per-user and per-legal-entity data
isolation is a hard requirement, not a nice-to-have. Full context (problem,
users, non-goals, learning goals) is in `ai-docs/mission.md`; stack rationale
in `ai-docs/tech-stack.md`; phased plan and current status in
`ai-docs/roadmap.md`.

The Phase 1 FastAPI backend (`backend/`) and a first slice of the Angular
frontend (`frontend/`: sign-in, legal-entity switcher and settings, gastos, ingresos,
bienes, contactos, cuentas bancarias, Modelo 130/303/349/390, libro registro export and import) exist so far. The LangChain/Claude RAG assistant
and the Telegram ingestion bot described in the tech stack and roadmap docs
are later phases — don't assume their code exists.

## Commands

### Make targets (run from the repo root; `make help` lists them)

- First run: `make setup db migrate` (venv from `PYTHON ?= python3.12`, `.env`
  from `.env.example`, both sets of dependencies, Postgres, migrations), then
  `make api` (migrates, then uvicorn on `:8000`) and `make web` (`ng serve` on
  `:4200`) in two terminals
- Tests: `make test` (backend then frontend), `make test-backend ARGS="..."`
  (extra pytest arguments), `make test-frontend`. No Docker or running server
  needed
- `make clean-deps` removes `backend/.venv` and `frontend/node_modules`

A Playwright MCP server (`.mcp.json`, version pinned) lets Claude Code drive the running app in a
real browser to check layout, which the jsdom tests cannot. It needs `make db`, `make api` and
`make web` running and a registered user; the recipe (widths, colour schemes, languages) is in
`frontend/DESIGN.md`, "Checking the UI in a browser". It does not replace `make test`.

The manual commands below are what the targets run.

Never prefix commands with `cd`. Use paths relative to the repo root (e.g.
`frontend/src/...`).

### Backend (run from `backend/`)

- Install deps: `pip install -e ".[dev]"` (requires Python 3.12+ — check
  `python3 --version`, it may not be the system default)
- Start Postgres: `docker compose up -d`
- Apply migrations: `alembic upgrade head`
- Create a migration after model changes: `alembic revision --autogenerate -m "..."`
- Run the API: `uvicorn app.main:app --reload`
- Run all tests: `pytest`
- Run a single test: `pytest tests/test_entities.py::test_entity_isolation_between_users`

Tests run against an in-memory SQLite engine with `get_db` overridden
(`tests/conftest.py`), not the Postgres container — the container is only
needed for manual dev work and real Alembic migrations.

### Frontend (run from `frontend/`)

- Install deps: `npm ci`
- Run the app: `npm start` (serves `http://localhost:4200`; the backend must
  be running on `:8000` — `/api` is proxied there)
- Build: `npm run build`
- Run all tests: `npm test -- --watch=false` (Vitest; HTTP is mocked, no
  backend needed)
- Regenerate API types: `npm run gen:api` (backend must be running; commit
  the updated `src/app/api/schema.ts`)

## Architecture

**Multi-tenant shape**: `User` → owns many `LegalEntity` → each entity owns
its `Income`, `Expense`, `Asset` rows (the three AEAT ledgers: Libro de
Ingresos, Libro de Gastos, Libro de Bienes de Inversión). Every entity-scoped
route is nested under `/entities/{entity_id}/...` and depends on
`get_owned_entity` (`app/api/deps.py`) — the single chokepoint for tenant
isolation. It 404s (not 403) when the entity doesn't belong to the current
user, so a caller can't even confirm another tenant's entity exists.
Isolation is enforced at this application layer, not via Postgres RLS.

**Legal entity** (`app/models/entity.py`, `app/api/v1/endpoints/entities.py`): besides name, NIF, CNAE and
IAE it carries three optional invoice details, `address` (free text, line breaks kept), `email` and `phone`,
stored trimmed and cleared with `null` (it has no IBAN: bank details live in its bank accounts, below), and two optional short texts of at most 5 characters,
`activity_code` and `activity_type`, the `Actividad` columns of AEAT's libro registro (the values in the one
real file are `A` and `05`; no code list is validated, nothing reads them yet and no report changes).
`PATCH /entities/{id}` edits all of them including the NIF
(the ledgers hold the *client's* or *provider's* tax id, never the entity's, so a new NIF rewrites no row),
and answers 422 to an explicit `null` for `name` or `nif` (the columns are NOT NULL). The IVA and IRPF regime
columns are stored but nothing reads them, so no screen offers them. `GET /entities/{id}/summary` counts the
entity's incomes, expenses, assets, contacts and bank accounts on request, so the delete warning is current. `DELETE` goes
through the ORM cascade, takes everything with it and has no undo. The SQLite tests do not enforce FKs, so they
cannot show an asset-to-gasto `RESTRICT` ordering failure; deleting an entity with a gasto, its linked asset, an
income, a contact and two bank accounts was tried once on the Postgres container and succeeded.

**Auth**: minimal JWT bearer flow (`app/core/security.py`,
`OAuth2PasswordBearer` in `deps.py`), no password reset/email verification —
sufficient for an invite-only tool. Password hashing uses `bcrypt` directly,
deliberately not `passlib` (unmaintained, its calibration code breaks against
modern `bcrypt` releases).

**Reports** (`app/services/reports.py`): computes Modelo 130 (IRPF pago
fraccionado), Modelo 303 (IVA) and Modelo 390 (annual rollup of four 303
quarters) from `Income`/`Expense` rows (and, for 130, `Asset` rows) for
manual entry into AEAT's Sede Electrónica. Modelo 130 is cumulative
year-to-date like the AEAT form: 20% of net income after the 5% gastos de
difícil justificación deduction (capped at EUR 2,000/year), minus YTD
retenciones and the amounts to pay recomputed for earlier quarters (not what
was actually filed). Asset amortization is part of gastos deducibles and also
reported on its own line (`amortizaciones`). It comes from
`app/services/amortization.py`, a pure function: each asset's
`amortization_method` (`monthly` default, `quarterly`, `full_year`) only
decides how much of the manual annual amount counts in the acquisition year;
later years count a quarter per quarter, and the total never exceeds the
acquisition cost. There is no disposal date, so editing or deleting an asset
rewrites past quarters. Modelo 303 groups IVA by rate, applies each expense's
`deductible_percentage` to IVA soportado, and reports exempt / non-subject /
reverse-charge bases separately, driven by `operation_type` on incomes and
expenses; 303 and 390 ignore assets themselves (a gasto an asset points at counts
in them like any other, see the purchase link below). `total_soportado_base` is the full base
of the taxable expenses (the deductible percentage only reduces the cuota),
so the form's one soportado base and cuota pair needs no summing in the
browser. That is the base casilla 28 wants: AEAT's 303 instructions say the bases go "sin prorratear", so a
prorrata does not change it; whether the same holds for a partly deductible purchase because of afectación is not
verified (`ai-docs/casilla-research.md`). The 130 also returns `gastos_casilla_02` (`gastos_deducibles` plus
`deduccion_dificil_justificacion`: AEAT's casilla 02 includes the 5 %) and `rendimiento_casilla_03` (ingresos minus
that, signed, not floored, so it equals `base_pago_fraccionado` only while that is positive); the two exist so the
user has one number to copy for 02 and 03, and no other figure changed. Not modeled: the 130 low-income
reduction (casilla 13), negative-result carry-forward (casilla 15), and
reduced rates for Ceuta/Melilla/La Palma. It is built for a single-activity
autónomo in estimación directa simplificada; treat output as a draft to check
before filing. Every report reads an income's euro `base_amount`, so an income in a foreign currency counts by its
converted base like any other (see **Foreign-currency incomes**); nothing here reads the currency, original amount or rate.

**Modelo 349** (`compute_modelo_349` in the same module; recapitulative
statement of intra-EU operations) covers services the entity *provides*
(operator key S, from incomes, by quarter of the issue date) and services it
*buys* (key I, from gastos, by quarter of `expense_date`). There is no operation
type for it: an income is on the 349 when it is `non_subject`, its
`client_country` (ISO alpha-2, optional, `Income.client_country`) is an EU
member other than ES, and its `client_tax_id` carries that country's VAT
prefix (`app/core/eu.py`; Greece is `GR` but its prefix is `EL`; the UK and
Northern Ireland are not EU for services). A gasto is on it (key I) by the exact
mirror: `reverse_charge`, `provider_country` an EU member other than ES, `provider_tax_id`
with that prefix; one classifier (`_classify_intra_eu`) serves both, taking the qualifying
operation type. Taxable and exempt gastos, and reverse-charge ones from Spain or outside the
EU, are neither counted nor flagged. Every qualifying gasto is taken as a *service*: the app has
no goods flag, so a purchase of goods would be reported as key I instead of A. Entries are
grouped by key, country and normalised VAT number (upper case, no spaces/dots/hyphens), so a
counterparty that is both client and provider is two operators (S, then I). An entry that might
belong but can't be placed (no country, no VAT number, prefix mismatch) goes in `revisar`, one list
for incomes and gastos (`source`, `entry_id`, `reference`, `date`, `party_name`, `reason`; the
reference of a gasto may be null) ordered by date then reference, and is never counted or silently
dropped; an operator whose net is zero or negative is shown with `revisar: true`, since a correction
should be a rectification. The report carries `totales`, one base and operator count per key (always
both S and I), never a figure that adds the two keys; the key I total never exceeds the 303's
`inversion_sujeto_pasivo_gastos` (equal when every reverse-charge gasto qualifies). The API refuses a
`client_tax_id` whose leading letters disagree with `client_country`, judged
on the merged values on PATCH; a tax id with no letters is kept as given.
Not modeled: goods, rectifications of earlier
periods, monthly returns and the EUR 50,000 threshold that forces them (the
annual option no longer exists), a separate accrual date (the period is by
issue date or `expense_date`; AEAT uses the date the IVA accrues), the AEAT upload file, VIES
checks. Key I was read against RIVA art. 79.1.4.º and AEAT's manual; still unverified: a provider
with no VAT number, which state's rule dates a purchase's accrual, and netting of provider credit notes.
The libro registro's clave `09` is a close but separate population (a gasto the libro cannot write,
for example an invoice number over 40 characters, still counts here). See `openspec/changes/add-modelo-349/`,
`openspec/changes/add-modelo-349-purchases/` and
`ai-docs/modelo-349-research.md` for what is and isn't verified against AEAT.

**Asset purchase link** (`Asset.expense_id`, nullable and unique): a purchase that is an asset
for IRPF is one invoice read two ways. The gasto (an `Expense`) is the invoice and feeds 303/390 like
any other, once, in the quarter of its date; the `Asset` pointing at it carries only the amortization.
Modelo 130 skips every gasto an asset points at (`_expenses_with_an_asset` in `reports.py`), so the
price is deducted only through the amortization. A linked asset's cost is the gasto's base: the
`acquisition_cost` column stays, and the expense and asset endpoints keep it equal (a base change
that would push the amortization above it is a 422). `acquisition_date` is the start of
depreciation (prefilled from the invoice date, editable, never changed by the gasto's date; the
name is historic). Only a taxable, 100 % deductible gasto outside the amortization accounts (680-682) can have an
asset, so the cost never includes non-deductible IVA; an asset whose IVA is not deductible (a laptop
also used privately at the same time) stays standalone with its cost typed including IVA. A gasto
with an asset cannot be deleted (409); deleting the asset makes the gasto a current gasto in 130
again. `POST /expenses` takes an optional nested `asset` and saves both or neither; linking or
unlinking an existing asset is `PATCH` of its `expense_id` (no screen for it). Not modeled: IVA on
a purchase over EUR 3,005.06, a bien de inversión for IVA (casillas 30/31, regularización). See
`openspec/changes/link-asset-to-expense/` and `ai-docs/asset-iva-research.md`.

**Gasto and ingreso categories** (`app/core/categories.py`): the `category` of a gasto and of an income is a
ContaSimple account (its PGC picklist), stored and sent as the account number text: 32 gasto accounts
(`ExpenseCategory`, `"600"` ... `"682"`, group 6) and 9 ingreso accounts (`IncomeCategory`, `"700"` ... `"769"`,
group 7; an income defaults to `"705"`). Members are named `A623` and the columns hold the number (`values_callable`),
so a table read by hand or by the future export shows account numbers. Both lists are fixed and deliberately not
freeform text, so don't add accounts that ContaSimple does not have. Nothing computes from the category except
`AMORTIZATION_CATEGORIES` (680, 681, 682): Modelo 130 already deducts asset amortization, so a gasto in one of these
cannot be an asset's invoice and the same depreciation must not also be entered as a gasto (the assets screen says
so). The price of an asset is the other overlap: enter the purchase as a gasto with the amortization toggle, not as a
gasto plus a separate asset. The account is not yet translated to AEAT's `G..` / `I..` concept codes of the Libro
Registro; that table belongs to the export. The frontend groups the accounts under their first two digits
(`core/accounts.ts`: `groupAccounts`, the `accountLabel` pipe giving `623. Name`, and a typed copy of the amortization
set), with names as `category.<code>` / `category.group.<prefix>` keys in both catalogues; see
`openspec/changes/use-contasimple-accounts/`.

**Gasto invoice details** (`Expense`, `app/core/invoice_types.py`): besides the provider's name and tax id a
gasto carries `invoice_number` (the provider's own, optional, trimmed, blank stored as `null`, at most 50
characters, not unique), `provider_country` (ISO alpha-2, optional) and `invoice_type`, `F1` full invoice or
`F2` simplified (a `StrEnum`, NOT NULL, default `F1`; rectifying invoices `R1`-`R5` are not modelled). The country
follows the same rule as an income's `client_country`: an EU country other than Spain needs a tax id that starts
with its VAT prefix, judged on the merged values on PATCH (`vat_matches_country`, now written out in three
places: incomes, contacts, gastos). They exist for the Libro Registro export, which derives everything else a
row needs (the NIF type, the reception number) and never backfills in a migration: gastos from before have no
number or country and are `F1`. No report reads them. The create form always sends `invoice_type` and sends the number and country only when filled; picking
a contact fills the country. See `openspec/changes/add-aeat-ledger-fields/`.

**Contacts** (`Contact`, `app/api/v1/endpoints/contacts.py`): the clients and
proveedores of one legal entity, under `/entities/{id}/contacts` like the
ledgers. A contact holds name, optional tax id and country (same VAT-prefix
rule as incomes, via `vat_matches_country`), an optional address (free text, copied into a new income's
`client_address`, not a default) and optional defaults: IVA rate,
operation type, IRPF rate, description, expense category (`default_category`), income category
(`default_income_category`), deductible percentage. A null default means "no preference", so the backend's own
defaults still apply. Picking a contact in a *create* form **copies** its
values into the form; the income or expense keeps its own `client_*` /
`provider_*` columns and only gains a nullable `contact_id` pointer
(validated to belong to the same entity, else 422). Never join to the
contact for a filed record: renaming a contact or changing its tax id must not
change past invoices or Modelo 349. Contact reads carry `income_count` and
`expense_count` (a correlated subquery, not stored). Deleting a contact is
always allowed; the delete endpoint nulls `contact_id` on that entity's
incomes and expenses itself (the FK also says `SET NULL`, but the SQLite test
engine does not enforce FKs), and the screen warns with the counts first.

**Bank accounts** (`BankAccount`, `app/api/v1/endpoints/bank_accounts.py`, `app/core/iban.py`): an entity's accounts under
`/entities/{id}/bank-accounts` like the ledgers (full CRUD, `get_owned_entity`): an `iban` and an optional `label`, all in
EUR with no currency stored. The IBAN is stored without spaces and in upper case, unique per entity (`uq_bank_accounts_entity_id_iban`,
a pre-check and an `IntegrityError` at commit both give 409; the same IBAN in two entities is allowed) and, **on the
account only**, checked on create by shape (two letters, two digits, up to 30 more) and the mod-97 checksum, a 422 otherwise; no
per-country length. On update the checksum is judged only when the IBAN differs from the stored one, so an account the migration
carried over from the entity's old free-text IBAN (copied as it was, even failing the check) can still be renamed. The list is
ordered by label, unlabelled last, then IBAN. An income's `payment_iban` (`PaymentIban` in `schemas/types.py`: normalised, blank
is null, 34 characters at most, **no checksum** and no check against the accounts) is a copy with no pointer, like a contact's
values: editing or deleting an account never changes an invoice, and the delete confirmation says so instead of counting invoices.
No report, 349 or libro registro row reads either. The migration `d5b2e8a41c93` made one unlabelled account per entity that had an
IBAN, set `payment_iban` on all of that entity's incomes and dropped `legal_entities.iban`; its downgrade copies the earliest
account back. See `openspec/changes/add-bank-accounts/`.

**Invoices** (`Income`, `app/services/invoice_pdf.py`): an income is also the invoice. `invoice_number` is
trimmed, required and unique per entity (constraint `uq_incomes_entity_id_invoice_number` plus a pre-check,
409 on create and update; the migration stops and lists duplicates instead of renumbering). The API never
assigns a number: `GET /entities/{id}/incomes/next-number?issue_date=` only suggests `YY` plus the highest
`YYNNNN` of that year plus one (computed, not stored, declared before `/{income_id}`), and the create form
prefills it until the user types in the field. An income also carries `client_address` and `notes` (free
text, trimmed, line breaks kept, blank stored as null; neither enters any Modelo figure) and `issued_at`,
set only by `POST .../{id}/issue` (current UTC time, the first value kept on a repeat, accepted on no
create/update, cleared by nothing). It locks nothing and no report reads it.
`GET .../{id}/pdf` renders the stored income with `fpdf2` and a bundled OFL font (Noto Sans, licence beside
it in `app/assets/fonts/`, so any script renders and no system library is needed). Labels are English
whatever the app language; amounts and dates keep the template's Spanish formats (`1.234,50`, `31.07.2026`,
`app/core/formatting.py`, from the decimals, never floats). The issuer block is the entity's *current* data
(VAT number `ES` + NIF), the client block what the income holds (the country as its ISO code); empty
optional values are left out. The payment section prints the income's own `payment_iban` in groups of four (a copy, see
**Bank accounts**), so a later edit of an account changes no invoice, and with none there is no payment section. An exempt, non-subject or
reverse-charge income prints "VAT not applicable" with no rate or amount whatever rate it stores, a taxable
one prints its rate (also 0 %), the withholding line appears only above 0, and `notes` sit under the totals.
On the edit page only, a PDF button (fetched as a blob through the interceptor, opened by `OPEN_BLOB` in
`core/open-blob.ts`) and "Mark as issued" (plain confirmation, then an "Issued on" badge and a notice) are
disabled while the form differs from the saved income. The notes get a suggested English legal mention
(`incomes/legal-mention.ts`: non-subject to an EU business, non-subject to a non-EU one, exempt; sources in
`ai-docs/invoice-legal-research.md`, several points there are unverified) on the create page and when the
operation type, country or tax id changes, replacing notes only while they are empty or still the previous
suggestion. VeriFactu and any locking are still deferred while the roadmap's date is 1 Jul 2027; an issued
invoice can be edited and re-downloaded. See `openspec/changes/add-invoice-pdf/`.

**Foreign-currency incomes** (`app/core/currencies.py`, `app/services/ecb_rates.py`, `endpoints/exchange_rates.py`,
`core/exchange-rates.ts`): an income has a `currency` (`Currency`: `EUR`, the default, and `USD`, the only foreign one;
adding another is one member there and one option in the form). A euro income has the four columns below null; a foreign
one has all four: `original_amount` (typed, above zero, two decimals), `exchange_rate` (units of the currency per 1 EUR, up
to eight decimals, read back as a string with at least four, `rate_text`), `exchange_rate_date` (the date of the ECB
*observation* the rate comes from, which is not the issue date) and `exchange_rate_source` (`ecb` or `manual`: a label the
client sends, not proof). **`base_amount` stays the euro figure and is derived** by `convert_to_euros` (`money(original /
rate)`, rounded once, half up; the same function the preview endpoint calls), so the API refuses a `base_amount` sent with
a foreign currency (422) and every report, the 349, the libro registro export and the entity summary read the euro base
and no figure depends on the currency, original amount or rate. A `PATCH` is judged on the merged values (the same
rules as create) and recomputes the base only when it touches `currency`, `original_amount` or `exchange_rate`; going back
to EUR clears the four columns and keeps the converted base unless the patch sends one. The rate is a snapshot, like a
contact's values: nothing joins the cache, so a later lookup moves no stored income. `original_iva_amount` and its two
siblings on `Income` are non-persisted properties, the invoice-currency figures only the PDF prints.
`GET /exchange-rates?currency=&date=` (any signed-in user; the rates are public) answers the ECB euro reference rate with
the requested and the observation date, resolving a weekend or TARGET holiday to the latest earlier day (404 when none in
ten days, 502 when the ECB is unreachable or its answer unreadable, 422 for EUR or an unsupported code without calling
it); `GET /exchange-rates/convert?amount=&rate=` is the euro figure, so the browser divides nothing. The ECB is reached
through the `RateProvider` protocol behind the `get_rate_provider` dependency (tests override it with a fake, **no test
touches the network**; `httpx` is a runtime dependency since this is the app's one outbound call) and every observation
read is cached in `exchange_rates` (primary key currency + observation date, insert-only, no entity column). The save never
calls the ECB: the client sends the rate and its source, so a failed lookup never blocks saving. An empty window comes back
from the live ECB as 200 with an empty body (checked 2026-11-18, `openspec/changes/add-foreign-currency-incomes/design.md`
Risks), which is read as "no observations", not as an error. The PDF prints a foreign income in its currency (`Price, USD`,
`TOTAL, USD`); a taxable one also prints `VAT amount, EUR` (the stored euro cuota, which can differ by a cent from the VAT
line above it) and `Exchange rate: 1 EUR = 1,0840 USD (ECB reference rate, 14.11.2026)` (`rate entered manually` for a manual
one, never "Banco de España"); exempt, non-subject and reverse-charge ones print neither line. Not modelled: gastos in a
foreign currency, a payment date or exchange difference, bank account currency, currency columns in the libro registro;
which ECB day applies before its 16:00 publication, whether the AEAT must be told the ECB rate is used and the quarter-end
revaluation are open (design Open Questions). See `openspec/changes/add-foreign-currency-incomes/` and
`ai-docs/foreign-currency-research.md`.

**Libro registro export** (`app/services/libro_registro.py`, `libro_registro_workbook.py`, `app/core/libro_registro.py`,
`endpoints/libro_registro.py`): the unified libro (AEAT type `T`, IRPF and IVA) of one entity as the Excel file Pre130
and Pre303 import, for the year to date through a chosen quarter (Pre130 wants it cumulative). `GET
/entities/{id}/libro-registro?year&quarter` is the preview, `.../file` the workbook (409 with the review items while
anything is unplaceable, 413 over AEAT's 4 MB). Two sheets, `EXPEDIDAS_INGRESOS` and `RECIBIDAS_GASTOS`, no bienes
sheet; the file is named `<year><NIF>T<name>.xlsx` (name reduced to letters and digits, Unicode kept, so the header
carries an ASCII `filename` and the real `filename*`). Nothing is stored and no ledger column or migration was added:
the quarter, the other party's identification (Spanish NIF cleaned, EU other than Spain type `02`, anyone else type
`06` with the country), the clave (`01`, `09` for an EU acquisition), the calificación (`S1`, `S2`, `N2`), the
reverse-charge and investment-good flags and the receipt number are derived per request. The derivation is a pure
function into typed rows (`build_libro_registro` gives a `LibroBook`); XlsxWriter writes them from one column table per
sheet (header texts and merges from AEAT's `LSI.xlsx`, so a layout fix is a data edit) with amounts as numeric cells
exact to the cent and real dates; openpyxl is a dev dependency used only to read the file back in tests. **An entry
with a review reason yields no row** and the file is refused until the list is empty (reasons: country or tax id
missing or invalid, VAT prefix mismatch, number over 20 characters for an income or 40 for a gasto, identifier over 20,
exempt income because its E1-E6 cause is not stored, an F2 gasto with deductible IVA or over EUR 3,000, the entity's
activity code, type or IAE epígrafe missing or malformed); a number or identifier is never truncated, a name is cut to
40 characters and is not a reason. Receipt numbers run 1..n over the year to date by date then creation, counted over
entries with a reason too so they do not shift when one is fixed. **Asset amortization goes out as `GY8` rows** of the
expense sheet, one per asset per quarter whose year-to-date amortization changed (the change comes from
`year_to_date_amortization`), type `SF`, no provider, IVA zero, dated the last day of the quarter and numbered in their
own sequence, because AEAT's Modelo 130 workbook (`ai-docs/aeat-design/Traslado_Libros_a_Casillas_130.xlsx`) reads
depreciation from the gastos sheet; the invoice of a linked asset is a normal row with `Bien de inversión = S` and no
concept or deductible expense, as `compute_modelo_130` treats it. The account-to-concept tables
(`IncomeCategory` to `I..`, `ExpenseCategory` to `G..`) are our judgement (`ai-docs/libro-registro-research.md`, section 5);
a test fails when an account has no concept. The preview carries the file's ingresos computables and gastos deducibles
beside `compute_modelo_130`'s two figures, computed independently, and `tests/test_libro_registro_api.py` reconciles them
for every quarter. **Not verified against AEAT** (the change's task 8.4, the user's to run through AEAT's validation
service and a Pre130/Pre303 import): the header layout, numeric cells, the empty identification type of Spanish parties,
invoice type `SF` on the amortization rows (fallback `F6`), how Pre303 treats reverse-charge rows, and whether Pre130 adds
the 5 % gastos de difícil justificación itself. See `openspec/changes/add-libro-registro-export/`. In the frontend the
`libro-registro/` view (`LibroRegistroData`, an `httpResource` keyed on entity and period, plus a blob request that reads
the name from `Content-Disposition`) shows the counts and the two sets of figures as the backend returns them, lists the
review items with a sentence per reason (`libro.reason.<reason>`, one per backend reason, checked against the generated
`libroReviewReasonValues`) and downloads through the interceptor and the injectable `SAVE_BLOB` (`core/save-blob.ts`). It
sits under its own "Exportar" nav group; a spec that opens it must answer the preview GET and `provideRouter([])`.

**Libro registro import** (`app/services/libro_registro_import.py`, `libro_registro_import_ledger.py`, `endpoints/libro_registro.py`,
`schemas/libro_registro_import.py`): the inverse of the export, for moving a ContaSimple history over once. `POST
/entities/{id}/libro-registro/import?dry_run=` takes the `.xlsx` as multipart (field `file`, default `dry_run=true`) and
returns the same `LibroImportReport` either way; the server keeps nothing between the dry run and the real call, which
read the whole file again. 413 over 4 MB, 422 for anything that is not the two sheets with AEAT's headers. **Errors block
the whole file** (a real run answers 409 with the report, a dry run 200): `date_invalid`, `amount_invalid`,
`code_unknown`, `unsupported_column` (recargo, cash criterion, retention on a gasto), `field_too_long`,
`invoice_number_missing`/`_duplicate`, `tax_id_country_mismatch`, `deductible_inconsistent`. **Warnings import with a
stated default**: `account_defaulted`, `operation_type_assumed`, `cuota_differs`, `deductible_rounded`,
`name_truncated`, `tax_id_not_vat`, `period_differs`, `entity_nif_differs`. The file is read by position through the
export's column table (`INCOME_ATTRIBUTES`/`EXPENSE_ATTRIBUTES` run parallel to it); `Número` alone is an income's
number, a gasto's is the combined serie-number, the retention is 0 when empty (never the model's 15), a gasto's
percentage is the ratio of Gasto deducible to the base rounded and capped at 100, reverse charge comes from the flag `S` only
(clave `09` with `N` imports as taxable at 0 % with a warning), amortization concepts are non-subject gastos in 680-682 and no asset is ever created. The category comes from the
reverse tables `INCOME_ACCOUNT_BY_CONCEPT`/`EXPENSE_ACCOUNT_BY_CONCEPT` (judgement; a test pins which concepts cannot
round-trip). **Rows already present are skipped, never changed**: an income by invoice number (a differing one is listed
as `different`), a gasto by the multiset of `(date, normalised tax id, number, base)`, so a ledger with more copies than
the file loses nothing. `contact_id` is set only when exactly one contact has the row's tax id; no contact is created.
The report reconciles the ledger *after* saving (the new rows are flushed, `compute_modelo_130`/`303` run on them, then
the transaction is rolled back for a dry run) with the file's own figures by the file's Ejercicio and Periodo, listing
the rows that explain a difference; the cents of a cuota and the deductible amounts that are not the base always show.
There is no undo and no batch id, hence the screen's advice to import a first migration into a new entity. Read for
checks only and never stored: Número recepción, activity columns, Bien de inversión. See
`openspec/changes/add-libro-registro-import/` and section 10 of `ai-docs/libro-registro-research.md`. The frontend view
(`libro-registro/libro-registro-import-view`, route `/importar` under the "Exportar" nav group, `LibroRegistroImportData`:
an `httpResource` POST of the chosen file for the dry run, `save()` for the real one) shows the report as returned, with a
sentence per reason in `libro.import.reason.<reason>` (a spec checks both lists against the generated ones); changing the
file or the entity drops the report, and a spec that opens it must provide the auth interceptor and `provideRouter([])`.

**Layering**: `app/models` (SQLAlchemy) → `app/schemas` (Pydantic, request/
response) → `app/api/v1/endpoints` (one module per resource) → `app/services`
(cross-model computation: the reports, the invoice PDF, the libro registro export and its import, and the ECB rate lookup). `app/models/base.py`'s
`TimestampMixin` provides `created_at`/`updated_at` on every model.

### Frontend (`frontend/`)

Angular SPA with standalone components, signals, Signal Forms and Angular
Material, in feature folders (`auth`, `entities`, `expenses`, `incomes`,
`assets`, `contacts`, `bank-accounts`, `reports`) over a `core/` of shared pieces (token store, HTTP interceptor,
entity context, money and date helpers, i18n). Versions are pinned exactly in
`package.json`. The visual rules (tokens, shell, components, accessibility,
number and date formats) are in `frontend/DESIGN.md`; follow it rather than
restating it here.

**Language and design tokens**: Spanish is the default UI language, English the
alternative, chosen per browser (`gestoria.locale` in `localStorage`, also sets
`<html lang>`). Every string is a flat key in `core/i18n-es.ts` (the reference)
and `core/i18n-en.ts` (typed against it, so a missing key fails the build).
Templates use the `t` pipe, code uses `I18n.t`; placeholders are `{{name}}` and
plurals are `key.one` / `key.other` picked by a numeric `count`. Validation and
HTTP errors are carried as keys and translated where shown, so
`httpErrorMessage` takes the `t` function. Fiscal terms (IVA, IRPF, Modelo,
casilla) stay Spanish in both languages. Colours come only from `--gs-*` tokens
in `styles.scss`, never hard-coded; they follow the OS light/dark scheme.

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
the backend, and a linked asset's cost is read-only in the asset dialog.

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
`income_count` / `expense_count`, so `LedgerTable` needed no change) and a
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

**Report views**: `reports/` has one view per model over `ReportsData`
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
`core/countries.ts` mirrors `app/core/eu.py`, and both are tested against the same
explicit 27-row table, so change them together.

**Same origin, no CORS**: the browser only talks to its own origin.
`proxy.conf.json` forwards `/api` to the backend in dev, and production is
expected to serve SPA and API from one origin behind a reverse proxy — so the
backend deliberately has no CORS middleware. Don't add one to make a dev
setup work.

**Generated API types**: `src/app/api/schema.ts` comes from the backend's
`/openapi.json` via `npm run gen:api` and is committed, so builds don't need
a running backend. It also exports the enum value lists
(`expenseCategoryValues`, `incomeCategoryValues`, `operationTypeValues`) the dropdowns use — there are
no hand-maintained copies of the backend's categories. The generator runs via
`npx` (it needs TypeScript 5; Angular needs 6) with `--default-non-nullable
false`, which makes defaulted request fields optional but also makes the same
fields optional in response types; the services narrow those.

**Money is a string end to end**: the backend returns amounts as decimal
strings and rounds to the cent itself, so the UI never does arithmetic on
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

**Session and tenancy**: the bearer token lives in `localStorage` behind an
interceptor; a 401 on any non-auth call clears it and returns to `/login`.
`/auth/login` is form-encoded, and Angular labels a `URLSearchParams` body
`application/json`, so the content type is set explicitly in `core/auth.ts`.
Every entity screen sits under `EntityGate`, which only renders them once the
user's entity list has loaded and is non-empty; data is fetched with
`httpResource` keyed on the selected entity, which cancels a superseded
request. Isolation is still enforced by the backend (`get_owned_entity`);
the UI hides nothing it relies on.

**Testing**: specs pin the language to English with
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

A spec that opens the asset dialog on a linked asset needs `provideRouter([])`: its cost note links to gastos.

**Testing gotcha**: `fixture.whenStable()` waits for pending HTTP, so a test
that awaits it (or a Material harness call, which stabilises implicitly)
while a request is outstanding hangs. Flush first, or settle with a
`setTimeout` plus `TestBed.tick()`, or wrap the harness call in
`manualChangeDetection`. Material animations are disabled in dialog tests
via `MATERIAL_ANIMATIONS`. A guard's confirmation keeps the navigation pending, and a harness call (`getAllHarnesses`
included) waits for pending navigations and requests, so a spec of the unsaved-changes guard reads and presses that
dialog through the DOM (`mat-dialog-container`) and checks for a dialog the same way. A router harness that
navigates by hand never calls `setUpLocationChangeListener()`, so a back-button spec calls it first.
