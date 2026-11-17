# Roadmap

## Phase 1 — Core ledgers (the actual ContaSimple replacement)

Goal: something genuinely useful standalone, before any AI or bot work.

**Status: backend hardened, frontend slice in place.** See `backend/` — data model, auth, CRUD for
all three ledgers, and the cumulative Modelo 130, rate-broken-down Modelo
303 and Modelo 390 computation are in place, covered by tests for CRUD,
cross-tenant isolation and report figures (SQLite-backed), with a single
initial Alembic migration verified by an upgrade/downgrade/upgrade cycle
and `alembic check` against Postgres 16. The Angular frontend (`frontend/`)
has a first slice: sign-in/registration, legal-entity switcher and
creation, the gastos, ingresos, bienes (assets) and contactos ledgers (list, add, edit,
delete; ingresos and gastos are added and edited on their own pages, `/ingresos/nuevo`, `/ingresos/:id` and the
same for gastos, which load the row by id, return to the list with its filter and sort, ask before leaving
with unsaved changes and go back to the list when the legal entity is switched, while contactos and bienes
keep dialogs: see `openspec/changes/move-ledger-forms-to-pages/`), the Modelo 130 view with a year/quarter selector, the Modelo 303
view (same selector; devengado in fixed 4/10/21 % rows, soportado as one
base and cuota) and the Modelo 390 annual view with each quarter's result.
The Modelo 349 (EU operations summary) covers the services the entity provides to
EU businesses (key S, from incomes) and buys from EU providers (key I, from
reverse-charge gastos): incomes and gastos record an optional country, and the quarter's
operators are listed per key with a "to review" list for entries that cannot be placed
(see `openspec/changes/add-modelo-349/` and `openspec/changes/add-modelo-349-purchases/`).
Contacts (clients and proveedores) are saved per legal entity with optional defaults (IVA,
operation type, IRPF, description, category, deductible percentage): picking one when creating an
ingreso or gasto copies its details into the form, so entering data is quicker (see
`openspec/changes/add-contacts/`).
Asset amortization feeds Modelo 130 (per-asset method: monthly, quarterly or full
year in the acquisition year, capped at cost). A purchase that is an asset is
entered once, as a gasto with its amortization: its IVA reaches the 303 and only
the amortization counts in the 130 (see `openspec/changes/link-asset-to-expense/`).
A legal entity can be edited and deleted from a settings page (Settings item in the entity switcher):
its name, NIF, CNAE and IAE, plus the address, email, phone and IBAN that invoices will print. Deleting
it asks for its name to be typed and lists how many incomes, gastos, bienes and contactos go with it
(see `openspec/changes/add-entity-settings/`).
An ingreso is also the invoice: the next number (`YYNNNN`) is suggested and unique per entity, the client
address and notes (with a suggested legal mention) are recorded, and the edit page opens a PDF in
English and can stamp the invoice as issued. VeriFactu and any locking stay deferred (see Deferred
below; see `openspec/changes/add-invoice-pdf/`).
A gasto records the provider's invoice number, country and invoice type (F1/F2), and the legal entity its
activity code and type, the one set of AEAT row fields that could not be derived (see
`openspec/changes/add-aeat-ledger-fields/`). On that groundwork the Libro registro screen (`add-libro-registro-export`)
previews and downloads the unified libro (type `T`) for a year to date through a quarter, the Excel file AEAT's
Pre130 and Pre303 import, every row derived from the ledgers, with a list of what cannot be placed and the file's
ingresos computables and gastos deducibles next to the Modelo 130's. The "`N2` or `S2`" question is settled by AEAT's
own design document: an EU business client is `N2`, `S2` is domestic reverse charge. The generated file has not yet
been through AEAT's validation service or a Pre130/Pre303 import (task 8.4 of that change, the user's to run).
The inverse exists too (`add-libro-registro-import`): an Importar screen reads ContaSimple's own export into a new
entity's incomes and gastos, all-or-nothing per file, skipping rows already present and reconciling the resulting
Modelo 130 and 303 with the file's figures. Its last task, importing the author's real file and comparing with the
figures already filed, is the user's to run.
Still missing: real deployment to a VPS. Known gaps behind the IVA views: the 303
does not carry negative results forward and does not split or regularise IVA on
investment goods above EUR 3,005.06 (casillas 30/31), and the
full-vs-proportional soportado base for partially deductible expenses is
unverified against AEAT. Two implementation notes
worth keeping in mind: the scaffold needs Python 3.12+ (not yet the
system default where this was built — see `backend/README.md`), and
password hashing uses the `bcrypt` library directly rather than `passlib`,
since `passlib` is unmaintained and its internal calibration code breaks
against modern `bcrypt` releases.

- Multi-tenant data model: users, legal entities, switching between them,
  strict per-user/per-entity isolation.
- CRUD for the three ledgers: Libro de Ingresos, Libro de Gastos, Libro de
  Bienes de Inversión.
- Fixed category picklists mirroring ContaSimple's own (its PGC accounts: 32 for gastos, 9 for
  ingresos) from day one — not freeform text to be re-bucketed later. Mapping an account to AEAT's
  `G..` / `I..` concept codes is part of the Libro Registro export (Phase 2).
- Asset entries with a manually-entered annual amortization amount (no
  automated AEAT coefficient tables yet), spread per asset by a chosen
  method and counted as a deductible expense in Modelo 130.
- Compute quarterly/annual totals matching AEAT's actual Modelo 130/303/390
  web-form boxes, displayed for manual entry into AEAT's Sede Electrónica.
- Built on FastAPI (Python) + Angular + PostgreSQL.

### Next up (Phase 1 follow-ups)

- **Copy a gasto and copy an ingreso**: a "Copy" action on a row of the gastos and ingresos lists (and on the
  edit page) that opens the create page (`/gastos/nuevo`, `/ingresos/nuevo`) prefilled from the chosen row, so
  a recurring invoice (the same client every month, the same provider's subscription) is a matter of
  changing what differs. Nothing is saved until the user saves the new entry, and the original is not touched.
  To settle when this is specified:
  - What a copy does not carry over: an ingreso gets a fresh suggested invoice number, today's date and no
    `issued_at`; a gasto's date becomes today and its provider invoice number is blank (it differs every time).
    Amounts, IVA, IRPF, category, operation type, party details, notes and `contact_id` are kept.
  - Whether a gasto's "amortized" choice and nested asset are copied (probably not: the asset is a separate
    purchase with its own start of depreciation).
  - How the source reaches the create page (a route state or a query parameter holding the id, loaded with
    `CrudData.item`), and that the unsaved-changes guard treats a copy as having changes only once the user edits it.
- **Bank accounts (IBAN) per legal entity**: a list of the entity's bank accounts, each with a currency
  (EUR, USD, PLN or GBP), an IBAN and optionally a label or bank name, with full CRUD (a list screen with a
  dialog, like contactos and bienes; deleting asks first). Accounts are scoped to the legal entity under
  `/entities/{id}/...` like the ledgers, so isolation goes through `get_owned_entity`.
  - When creating or editing an ingreso (the invoice), the user picks one of the entity's accounts from a
    dropdown, so an invoice in USD, PLN or GBP can show the matching account. The income keeps its own copy of
    the chosen IBAN (and currency) as a stored value, not only a pointer, so renaming or deleting an account
    never changes a past invoice (the same copy-not-join rule as contacts). The invoice PDF prints the chosen
    IBAN in its payment section; with none chosen it falls back to the entity's single IBAN, then to no payment
    section.
  - Open questions to settle in the change's design: whether the entity-settings IBAN field is replaced by the
    list (a migration would turn it into the first EUR account), whether the account's currency should also
    set the invoice's currency (amounts in the ledgers are EUR only today, and the Modelos are computed in EUR,
    so a foreign-currency invoice needs its own decision on exchange rate and which amount feeds the reports),
    and whether one account can be marked as the default for new invoices.
- **Tax calculator** (a what-if estimate of take-home pay, like https://avtonomo.com/uk): the user types an
  expected income and gets the yearly and monthly taxes and the net amount, before any ledger entry exists.
  Unlike the Modelo views, which compute from the saved ledgers, this one runs on typed inputs.
  - Inputs, as that page offers them: monthly income before taxes and IVA (in EUR, USD, PLN or GBP), the kind
    of client (Spanish company, private individuals in Spain, EU company, non-EU company, which decides whether
    IVA is charged or reverse-charged), an alternative "I know the net amount I want" mode, the share of
    expenses (almost none or about 10 %), the autonomous community, and whether the user is already registered
    as autónomo (not yet, registered since 2023, or earlier) so the first-year flat rate (tarifa plana) can
    apply. A simple mode (one person, no children) and a detailed one (family situation) are possible.
  - Outputs: net monthly income, IRPF and the cuota de autónomos per month and year, IVA (Modelo 303, zero
    for reverse-charge clients), the quarterly Modelo 130 payments with the first deadline, an amount to set
    aside per month, and a step-by-step breakdown of how each figure was reached. Possible extras: a
    comparison without the flat rate, and the casillas 01-19 of the Modelo 130 per quarter.
  - Fits the project's rules: every figure is a labelled draft estimate, not tax advice, with the date its
    rules were last checked and a source (BOE, AEAT or Seguridad Social) for each. Calculations should be done
    by the backend from decimal strings, like the reports, with no float arithmetic on money.
  - Reuses what exists (the cumulative Modelo 130 logic in `app/services/reports.py`) but adds what the app
    does not model today and needs its own research first, in the style of `ai-docs/modelo-349-research.md`:
    the cuota de autónomos scale and the tarifa plana, the state and regional IRPF scales with personal
    minimums for each community (the Basque Country and Navarra have their own systems, so they would be left
    out or flagged), and the first-year reduction. These scales change every year, so they should be data
    that is easy to edit, not code. The Modelo 100 entry under Deferred shares the same scale research.
  - Open questions for the change's design: whether it is a screen inside the signed-in app, a public page
    that needs no account (the app is invite-only today), or both; whether it can prefill from an entity's
    year-to-date ledgers for an estimate of the rest of the year; and whether the calculator reads the bank
    account currencies above or keeps its own currency list.

## Phase 2 — AEAT export upgrade + AI assistant

Two independent tracks, same phase:

- **AEAT Libro Registro Excel export**: done for ingresos and gastos (see Phase 1 status above): AEAT's
  normalized Excel schema for the Pre303/Pre130 "Importar libro de registro" import button, auto-filling
  the declaration form. Confirmed viable for the author's regime (IVA régimen general, not under SII or
  cash-criterion). Follow-ups are listed under Deferred.
- **AI assistant**: build the RAG pipeline with LangChain (Python), inside
  the same FastAPI codebase. Curated corpus: relevant AEAT Manual Práctico
  sections + TGSS pages. Claude as the LLM. Always grounded with citations;
  always carries a "not formal tax advice" disclaimer; never gives
  prescriptive optimization advice (no "do X instead of Y" recommendations).

## Phase 3 — Frictionless capture via Telegram

- Telegram bot (webhook handled by the FastAPI backend).
- User sends a photo or PDF of an invoice/receipt.
- Image/PDF forwarded directly to the Claude API for structured extraction
  (date, amount, IVA, counterparty, etc.) — no separate OCR pipeline.
- Extracted data becomes a draft ledger entry, pending user confirmation.

## Phase 4 — Financial dashboard and reminders

Builds on the Phase 1 ledgers and Modelo calculations only, so it does not depend on Phases 2 or 3 and
can be pulled forward. Everything here is informational: the app reminds and explains, it never files,
pays or changes a figure by itself (see `ai-docs/mission.md`).

- **Financial dashboard**: an entity-specific dashboard with quarter and year-to-date views of income,
  expenses, profit, estimated IVA and IRPF, and unpaid client invoices. Each figure links to the ledger
  entries behind it. Tax figures are labelled as draft estimates; cash received is shown only once
  invoice payments are recorded (see client payment reminders below).
- **Tax calendar and filing reminders**: shows the Modelo 130, 303, 349 and 390 obligations that apply to
  the selected entity, with the relevant period, filing deadline and any earlier direct-debit deadline.
  Dates are sourced from the AEAT taxpayer calendar
  (https://sede.agenciatributaria.gob.es/Sede/calendario-contribuyente.html) and reviewed for each tax year.
  - Each obligation is tracked as upcoming → draft ready → filed, with an optional AEAT receipt number and
    filing date. If payment is due, payment is tracked separately: payment pending → paid.
  - The user is reminded before a deadline, and overdue items stay visible until marked complete.
  - A calculated Modelo or an exported book never counts as filed automatically.
- **Client payment reminders**: issued invoices get a due date and a payment status. Upcoming and overdue
  payments show in the dashboard and in notifications, and the user can record a payment date and amount.
  The first version reminds the app user; reminders to clients can follow later.
- **Possible deduction hints**: reviewable hints when an expense may need attention, for example a missing
  receipt, an unusual deductible percentage, or a purchase that may need asset treatment. Each hint explains
  its reason, links to the relevant entry and can be dismissed. Hints never change a deduction
  automatically. This matches the project's informational, citation-backed approach.

## Deferred / explicitly out of scope for now

- Libro registro import follow-ups (the import itself exists, see `openspec/changes/add-libro-registro-import/`):
  undoing an import (nothing marks the rows an import created, so the way back is deleting the entity, which is
  why the screen asks for a first migration into a new one), reading the `BIENES-INVERSION` sheet and
  recognising `GY8` rows as assets (they import as plain gastos in 680-682), creating contacts from the file,
  a cuota override so the 303 can match a file to the cent (the app recomputes the cuota from base and rate), and
  files other than ContaSimple's own export.
- Libro registro export follow-ups: the bienes de inversión sheet (needs a tipo de bien, accumulated
  figures and IVA regularisation; Pre130 reads amortization from `GY8` rows of the gastos sheet, so the
  file has two sheets), whether the 303 should skip simplified (F2) invoices, as AEAT does (the export lists
  an F2 gasto with deductible IVA for review instead), a reconciliation of reverse-charge purchases against the
  303 (the 130 is reconciled in a test), the exemption cause (E1-E6) of exempt incomes, and the Modelo 100
  import, which can reuse the same derivation (`app/services/libro_registro.py`).
- Modelo 100 (annual IRPF return), postponed. The aim is a full return: personal data, state and
  autonomous-community scales, deductions and other income, not only the activity. That is a different
  kind of feature from the other Modelos: IRPF belongs to a person while the app is per legal entity, and the
  scales and deductions change every campaign year, so they need their own research (AEAT sources and
  casillas, as in `ai-docs/modelo-349-research.md`) before any design. The first slice would be an annual
  summary of the economic activity laid out for Renta WEB: the activity figures already exist in the
  year-end Modelo 130, but the annual rendimiento neto may differ from the 130's payment-on-account
  calculation (unverified), and it needs a record of the Modelo 130 payments actually filed (today they are
  recomputed). The libro registro export may also feed Renta WEB through AEAT's "Traslado Libros a Casillas RW"
  table (not read yet, not in `ai-docs/aeat-design/`).
- Modelo 349 beyond services provided and bought: goods (a purchase of goods is reported as a service today),
  rectifications of earlier periods, monthly returns with a warning when the
  EUR 50,000 quarterly threshold is crossed (Spain counts services in it; there
  is no annual option any more), a service/accrual date on incomes so the period
  follows AEAT's devengo rule, the AEAT upload file, and VIES validation of VAT
  numbers. Facts and open questions: `ai-docs/modelo-349-research.md`. Modelo 347 shares the
  per-counterparty aggregation and is a natural follow-up.

- Automated AEAT amortization-coefficient tables (manual entry is enough
  for Phase 1; revisit once the core ledgers are solid).
- VeriFactu-compliant certified invoicing (autónomo mandate starts
  1 Jul 2027 — revisit well before that date, not now).
- SII integration (doesn't apply — large-business-only regime).
- WhatsApp ingestion (only revisit if friends using the app specifically
  refuse to use Telegram).
- Opening this up beyond invite-only friends/family.
