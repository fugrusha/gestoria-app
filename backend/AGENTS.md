# AGENTS.md — backend

FastAPI + SQLAlchemy + Alembic, Python 3.12+. Project context, the tenancy rule and the commands for the whole repo are
in `../AGENTS.md`; the frontend is `../frontend/AGENTS.md`.

## Commands

Prefer the make targets from the repo root (`make api`, `make migrate`, `make test-backend`). What they do not cover:

- A single test: `make test-backend ARGS="tests/test_entities.py::test_entity_isolation_between_users"`
- A migration after a model change, from `backend/` (Alembic reads `alembic.ini` and `.env` relative to it):
  `.venv/bin/alembic revision --autogenerate -m "..."`, then read the generated file before applying it
- Dependencies are pinned in `requirements.lock` (exact versions with hashes, runtime only, compiled for Python 3.12 on Linux
  by `pip-compile`), which the production image installs with `--require-hashes` and `make setup` installs first, so tests
  run on what ships. `pyproject.toml` stays the place for minimum versions: after editing its `dependencies`, run `make lock`
  (needs Docker; keeps existing pins), and `make lock LOCK_ARGS=--upgrade` to take newer releases, then `make setup` and
  `make test-backend` before committing the new lock. Nothing alerts you to a vulnerable pin; upgrading is manual. `pytest`
  is not in the lock (dev extra only), and `--no-deps` is deliberate: the lock is complete, so pip never resolves anything
- After changing a request/response schema or an enum, regenerate the frontend types (`../AGENTS.md`, **Generated API types**)
- Ruff (`make lint-backend`) is pinned in the `dev` extra of `pyproject.toml`, not in the lock. From `backend/`,
  `.venv/bin/ruff check --select I --fix .` fixes import order. Imports wrap at 88 columns; other lines are not checked
  for length. Import order is not checked in `alembic/versions/`. A model named only in a `Mapped["..."]` annotation is
  imported under `if TYPE_CHECKING:`

Tests run against an in-memory SQLite engine with `get_db` overridden
(`tests/conftest.py`), not the Postgres container — the container is only
needed for manual dev work and real Alembic migrations. SQLite does not enforce FKs, so a test cannot show an FK failure.

## Layering

`app/models` (SQLAlchemy) → `app/schemas` (Pydantic, request/
response) → `app/api/v1/endpoints` (one module per resource) → `app/services`
(cross-model computation: the reports, the invoice PDF, the libro registro export and its import, and the ECB rate lookup). `app/models/base.py`'s
`TimestampMixin` provides `created_at`/`updated_at` on every model. `app/core` holds the pure pieces (money, categories, EU table, IBAN, formatting, amortization).

## Architecture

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

**Auth**: Google OpenID Connect ID tokens are verified server-side by the
injectable verifier (`app/services/google_identity.py`) for signature,
issuer, audience and expiry; only verified emails in the normalized
`GOOGLE_ALLOWED_EMAILS` JSON list are admitted. An unset/empty list denies
everyone. `GOOGLE_CLIENT_ID` is exposed only through public `/auth/config`.
Users bind to unique `google_sub`; the application continues issuing its own
HS256 JWT with the local user UUID, and `get_owned_entity` remains the tenant
isolation chokepoint. The migration refuses to upgrade when any user rows
exist; operators must verify an empty users table before rollout and must not
delete or reassign accounts to force migration. See `README.md` for coordinated
backend/frontend rollout and authorized-origin setup.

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
before filing. Every report reads the income/expense euro `base_amount`, so a foreign-currency entry counts by its
converted base like any other (see the currency notes below); nothing here reads the currency, original amount or rate.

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
Registro; that table belongs to the export. See `openspec/changes/use-contasimple-accounts/`.

**Gasto invoice details** (`Expense`, `app/core/invoice_types.py`): besides the provider's name and tax id a
gasto carries `invoice_number` (the provider's own, optional, trimmed, blank stored as `null`, at most 50
characters, not unique), `provider_country` (ISO alpha-2, optional) and `invoice_type`, `F1` full invoice or
`F2` simplified (a `StrEnum`, NOT NULL, default `F1`; rectifying invoices `R1`-`R5` are not modelled). The country
follows the same rule as an income's `client_country`: an EU country other than Spain needs a tax id that starts
with its VAT prefix, judged on the merged values on PATCH (`vat_matches_country`, now written out in three
places: incomes, contacts, gastos). They exist for the Libro Registro export, which derives everything else a
row needs (the NIF type, the reception number) and never backfills in a migration: gastos from before have no
number or country and are `F1`. No report reads them. See `openspec/changes/add-aeat-ledger-fields/`.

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
create/update, cleared by nothing). No report reads it; it locks the income (**Issued invoices and rectificativas**, below).
`GET .../{id}/pdf` renders the stored income with `fpdf2` and a bundled OFL font (Noto Sans, licence beside
it in `app/assets/fonts/`, so any script renders and no system library is needed). Labels are English
whatever the app language; amounts and dates keep the template's Spanish formats (`1.234,50`, `31.07.2026`,
`app/core/formatting.py`, from the decimals, never floats). The issuer block is the entity's *current* data
(VAT number `ES` + NIF), the client block what the income holds (the country as its ISO code); empty
optional values are left out. The payment section prints the income's own `payment_iban` in groups of four (a copy, see
**Bank accounts**), so a later edit of an account changes no invoice, and with none there is no payment section. An exempt, non-subject or
reverse-charge income prints "VAT not applicable" with no rate or amount whatever rate it stores, a taxable
one prints its rate (also 0 %), the withholding line appears only above 0, and `notes` sit under the totals.
VeriFactu is still deferred while the roadmap's date is 1 Jul 2027. See `openspec/changes/add-invoice-pdf/`.

**Issued invoices and rectificativas** (`endpoints/incomes.py`): once `issued_at` is set, `PATCH` answers 409 for any field but
`category` (not printed, read by no report) and `DELETE` answers 409; only deleting the whole entity removes it. A correction
is a new income, a *factura rectificativa por diferencias*: `rectifies_id` (an issued income of the same entity, same currency,
set on create only), `rectification_code` `R1`-`R4` and `rectification_reason`, all three or none. Its amounts are the
differences, so base and original amount may be negative and every report just adds them; a wrong client or number is a full
cancellation plus a new invoice. `next-number?rectifying=true` suggests the separate series `RYYNNNN` (RFACT art. 6.1.a). A draft
stays deletable and its number is suggested again, which avoids a gap; a deleted draft below the highest number leaves one.
Incomes imported from a libro have no `issued_at` and stay editable until marked. Limits: the reprinted PDF still takes the
entity's *current* details; a PDF can be downloaded and sent without marking it issued; the 303/390 net a rectificativa into
the rate rows (AEAT's form has separate modification casillas) and the 349 nets it in the quarter of its own date (no
rectifications section); the libro export writes its `R` type, which the libro import refuses (`code_unknown`). See
`openspec/changes/lock-issued-invoices/`.

**Foreign-currency incomes** (`app/core/currencies.py`, `app/services/ecb_rates.py`, `endpoints/exchange_rates.py`):
an income has a `currency` (`Currency`: `EUR`, the default, and `USD`, the only foreign one;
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
one, never "Banco de España"); exempt, non-subject and reverse-charge ones print neither line. Not modelled:
a payment date or exchange difference, bank account currency, currency columns in the libro registro;
which ECB day applies before its 16:00 publication, whether the AEAT must be told the ECB rate is used and the quarter-end
revaluation are open (design Open Questions). See `openspec/changes/add-foreign-currency-incomes/` and
`ai-docs/foreign-currency-research.md`.

**Expense currency storage** (`Expense`, revision `390acb047696`): the same five snapshot fields and
precision as incomes: `currency` is a non-null `String(3)` with application/server default EUR;
`original_amount` is `Numeric(12,2)`, `exchange_rate` `Numeric(18,8)`, plus observation date and
`ecb`/`manual` source. The four foreign fields are null for EUR, required for USD, the only foreign
currency. `original_amount` is a **pre-tax service invoice base**, not foreign tax or the bank debit;
`base_amount` and all existing amount properties remain EUR. The migration changes no amount column.
Supported scope is initial valuation under ordinary accrual, not goods/customs, foreign-tax accounting,
payments/spreads, exchange differences or revaluation. Invoice date is only a conversion-date default;
the applicable devengo needs review (`ai-docs/foreign-currency-research.md`, section 2.4).
Deploy the additive migration/backend before the matching frontend. Downgrade takes a table lock and
refuses any non-EUR expense rather than silently dropping provenance. Roll back entry through the
frontend while retaining the currency-aware backend/columns; do not restore an older backend that can
edit USD euro bases independently. See `README.md`, **Expense currency migration and rollback**.
The expense create API accepts either EUR + base or a complete USD snapshot without `base_amount`
(explicit null currency/base is also 422). `validate_currency_snapshot` and `apply_currency_patch`
in `core/currencies.py` share income rules without importing endpoints: a numeric amount/rate/currency
PATCH derives the euro base; description/expense-date/rate-date/source-only PATCH preserves it.
Switching to EUR clears foreign fields and retains the converted base unless a new one is supplied.
Conversion and merged validation precede any mutation or nested asset checks; save never asks the
rate provider. An eligible linked asset's cost follows every derived euro-base change, while annual
amortization and its start date remain EUR/independent. For example, USD 1000 / 1.0840 gives cost
922.51 EUR; rate 1.1000 changes it to 909.09 EUR, but rate 4.0000 is rejected atomically when annual
amortization is 300.00 EUR. Existing taxable/full-deductibility/category restrictions and same-entity
contact/asset checks still apply; USD changes no authentication or 404 tenancy behavior.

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
the 5 % gastos de difícil justificación itself. See `openspec/changes/add-libro-registro-export/`.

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
`openspec/changes/add-libro-registro-import/` and section 10 of `ai-docs/libro-registro-research.md`.

**Expense PDF import** (`app/services/expense_pdf/`, `endpoints/expense_import.py`, `schemas/expense_import.py`,
`app/core/expense_pdf.py`): `POST /entities/{id}/expenses/import-pdf` (multipart `file`, `get_owned_entity`, a plain
`def`) reads one provider PDF into an **unsaved draft** gasto and stores nothing, not even the file; the
response is `ExpenseDraft` (`recognized`, `document_kind`, `values`, `fields`, `warnings`). It is pure text, local and
offline: no OCR, no LLM, no outbound call (a test makes every transport fail), and nothing the document says reaches a
log. `reader.extract_text` is the only code that touches a PDF (`pypdf`, default mode, a runtime dependency since this
change, floor `>=6.0` for the FlateDecode decompression limits added after CVE-2025-55197): 5 MiB
(read as `MAX_BYTES + 1`, 413 above it), 10 pages, about 100,000 characters (read no further, not an error), control
characters stripped, runs of 5 or more blanks cut to 4 and runs of blank lines to 2 (`parsing.cap_runs`, applied in
`sanitise` and again at the top of `recognize`, so a layout may rely on at most 4 blanks in a row); errors are `HTTPException(detail={code, message})` with `not_a_pdf`, `too_many_pages`, `no_text`,
`unreadable` (422) and `too_large` (413), typed in `openapi.json` as `ExpenseImportRejected`. **An encrypted file is
`unreadable` even with an empty password**, which a real TGSS advice has (open decision, `ai-docs/expense-pdf-research.md`
section 6). `values` holds the `ExpenseCreate` fields, all optional, money as strings, no `asset`, no `exchange_rate*`;
`fields` has **every** field name with a state (`found`, `suggested`, `missing`, `warning`) and an optional warning code
(a `missing` field can still carry one: `unsupported_currency`, `total_only`); `warnings` carry a stable `code`, the
English `message` is only a fallback because the client translates by code, and `total` (a two-decimal string) with
`currency` (`EUR` or `USD`) are optional and set only on `total_only`, `amounts_do_not_add_up` and a notice's
`not_an_invoice` when a total was read, so the screen can show the amount the message mentions. Precedence per field (`draft.py`): the
document, then the matched contacto's default, then the recognizer's constant, then `missing`; **category and deductible
percentage come from a contacto only**, never from a recognizer. A provider recognizer returns the printed legal name as a
`found` `provider_name` (`LayoutRecognizer.name_pattern`) and keeps the same fixed name in `constants` for contacto
matching; the country stays `suggested` (design decision 4; the delta spec's scenario says `found`, which the code does not
do). After the precedence, a `provider_country` that fails `vat_matches_country` against the draft's tax id (an `EU` OSS
number with the `IE` constant, a marketplace address country) is dropped to `missing` and the tax id kept, so a completed
draft always passes `ExpenseCreate` (a round-trip test over every recognizer fixture pins it). The contacto is matched only inside the entity (query by
`entity_id`), by normalised tax id (`normalise_tax_id`: case, spaces, hyphens, dots, EU VAT prefix, `EL` included) or, for
a document with no provider tax id, by the recognizer's fixed provider name, case-insensitive; zero or several matches
link nothing. A recognizer's `constants` may carry any draft field (Sanitas's CIF): it shows as `suggested`, and a
`provider_tax_id` constant is not read as printed, so a name match still applies. The entity's own tax id is never the
provider's, and an issued invoice (`issued_invoice_own_layout`, `issued_invoice_template`, matched only when the entity's
id follows the issuer label) returns the `issued_invoice` warning with every field `missing` and no contacto match.
Amounts go through `amounts.amount_fields`: base + IVA against the total within ±0.02 (printed values kept, a larger gap is
`amounts_do_not_add_up`), a total with no split is `total_only` and never a derived base, USD returns `currency` and the
pre-tax `original_amount` with no euro figure, any other currency is `unsupported_currency`, a lone `1,234` is read as
thousands with `ambiguous_amount`, an amount over 10 integer digits (the `Numeric(12,2)` columns) is refused as missing and
never raises. A printed 0 % rate counts as a zero IVA amount so the check runs. `registry.recognize` never raises: a
recognizer that fails is skipped, and if the generic reader fails too the answer is an empty `unknown` document. Reverse charge is read
from either wording (`Reverse charge applies`, `Tax to be paid on reverse charge basis`). A **notice** is a payment notice
or a bank advice (Sanitas, TGSS in the CaixaBank and Santander layouts): no base, no invoice number, `iva_rate` suggested 0,
warnings `not_an_invoice` and `total_only`, a suggested operation type (TGSS `non_subject`, Sanitas `exempt`: the owner's
accounting judgement, not in the delta spec, which leaves it to the contacto or `missing`; a contacto's default and a
printed value still win), and a bank's name or tax id is never the provider.
**Adding a recognizer**: a module in `app/services/expense_pdf/` with a `LayoutRecognizer` subclass (`id`, `constants`, a
`fingerprint` regex, `read`), built with `invoice_document` (or `not_an_invoice`), then one instance appended to
`ISSUED_INVOICE_DETECTORS`, `PROVIDER_RECOGNIZERS` or `NOTICE_RECOGNIZERS` in `registry.py` (tried in that order, then
`generic`); the endpoint and the form do not change. The fingerprint is the provider's own legal name anchored at the start
of a line (the marketplace layout is the one layout fingerprint and is last), never a phrase a customer's data could
contain; write the labels to tolerate amount-before-label and label-row-then-value-row; a recognizer that raises is skipped
and logged by id and exception class only, falling to the next and then `generic`. Regexes need no adjacent optional blank
runs and no lazy amount patterns (a long run of spaces after a label took minutes before the rewrite), and the issued
detectors find the closing label once and slice. `tests/test_expense_pdf_hostile.py` parametrizes over
`ordered_recognizers()` with 100,000-character hostile shapes and a 2 s bound, so a new recognizer needs a `HEADERS`
entry there and a round-trip fixture in `tests/test_expense_pdf_roundtrip.py`. **Fixtures are synthetic**
(invented names, tax ids and amounts that copy a real layout): the real samples in `ai-docs/invoice-examples/` hold the
owner's identifiers and are never copied into tests, docs or the repo. **Known gap**: an issued invoice in a layout
neither detector knows is not detected, and the generic reader then takes the client's tax id (the only other one on the
page) as the provider's and can link the client's contacto (the design says the provider tax id would be missing; it is
not). Not modelled: scans and OCR, any AI step,
storing the PDF as a justificante, issued invoices as ingresos, bulk upload, duplicate detection. See
`openspec/changes/add-expense-pdf-import/` and `ai-docs/expense-pdf-research.md`.
