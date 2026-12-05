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
A Copy action on each row of the ingresos and gastos lists, and on the edit page of each, opens the create page
prefilled from that entry (`/ingresos/nuevo?copy=<id>`, `/gastos/nuevo?copy=<id>`; the source is loaded by its id, so a
reload or a link works). A new ingreso gets the suggested number, today's date and no issued stamp, a new gasto today's
date, no provider invoice number and no amortization; the rest, including the link to the contact, is carried over, and
nothing is saved until the user saves (see `openspec/changes/copy-ledger-entry/`).
Asset amortization feeds Modelo 130 (per-asset method: monthly, quarterly or full
year in the acquisition year, capped at cost). A purchase that is an asset is
entered once, as a gasto with its amortization: its IVA reaches the 303 and only
the amortization counts in the 130 (see `openspec/changes/link-asset-to-expense/`).
A legal entity can be edited and deleted from a settings page (Settings item in the entity switcher):
its name, NIF, CNAE and IAE, plus the address, email and phone that invoices will print. Deleting
it asks for its name to be typed and lists how many incomes, gastos, bienes, contactos and bank accounts go
with it (see `openspec/changes/add-entity-settings/`).
Each entity keeps a list of bank accounts (Cuentas bancarias, in the Libros group): an IBAN, checked and stored
without spaces and unique per entity, and an optional label; every account is in EUR and no currency is stored.
An ingreso picks one on its form (a single account is preselected on a new ingreso) and keeps only its own copy of
the IBAN (`payment_iban`, no pointer to the account), so editing or deleting an account never changes a past
invoice, and the PDF prints that IBAN, or no payment section without one. The entity's former IBAN field became
the first account and the payment IBAN of its existing ingresos in the migration (see
`openspec/changes/add-bank-accounts/`).
An ingreso can be in US dollars (`currency`, EUR by default): it stores the original amount, the exchange rate, the
rate's date and its source, and its euro `base_amount` is derived from them when it is saved, so every Modelo, the 349
and the libro registro read euros and change in no figure. The form looks the rate up from the ECB's euro reference
rate for the rate date (cached, never fetched on save, editable by hand) and shows the euro base the backend converts; the
invoice PDF prints the amounts in dollars and, when it carries IVA, the cuota in euros and the rate used. USD
service gastos now use the same snapshot convention: original pre-tax service base, editable rate/date and
source, backend EUR conversion, stored edit snapshots and fresh rates on copies. Linked asset costs follow
the converted EUR base atomically; annual amortization stays EUR and combined create requires a current
EUR preview. Reports and libro registro remain euro-only; imports preserve existing USD snapshots by skipping
matches, but create EUR rows in a fresh entity. This is bounded initial valuation under ordinary devengo:
invoice date is only a lookup default, not a universal accrual date. Foreign taxes, goods/customs, payments,
exchange differences and bank account currency remain open (`add-foreign-currency-expenses`; see Next up and
`openspec/changes/add-foreign-currency-incomes/`).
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
does not carry negative results forward, does not compute self-assessed IVA on reverse-charge purchases,
and does not split or regularise IVA on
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
- Import a gasto from a provider's PDF: on the create-gasto page, "Import from PDF" reads the PDF's text layer on
  the server, recognises the provider's layout (Anthropic, OpenAI, Apple, Digi, ExpresHub, UCBI, the marketplace-seller
  layout, and the Sanitas and TGSS notices; anything else gets a conservative generic reading), and prefills the form
  with a per-field mark for the user to review; nothing is saved and no copy of the file is kept (see Phase 3a and
  `openspec/changes/add-expense-pdf-import/`, `ai-docs/expense-pdf-research.md`).
- Built on FastAPI (Python) + Angular + PostgreSQL.

### Next up (Phase 1 follow-ups)

- **Foreign-currency invoices (USD first; PLN and GBP possible later)**: USD incomes and the bounded USD
  service-expense slice are implemented (see Phase 1 status and `openspec/changes/add-foreign-currency-incomes/`,
  `openspec/changes/add-foreign-currency-expenses/`); the cases below remain open.
  - Done: an income has a `currency` (EUR by default), its original amount, the exchange rate, the rate's date and its
    source (`ecb` or `manual`), and the euro `base_amount` is derived once when it is saved, so the ledgers and every
    Modelo stay in EUR. The rate lookup defaults to the invoice date but the applicable devengo needs review;
    the stored date is the observation used, and one snapshot is not a claim that IVA and IRPF always have
    identical dates/rates (`ai-docs/foreign-currency-research.md`). Rates are cached, never fetched on save, and
    editable by hand. The invoice PDF prints the amounts in the invoice's currency, and for a taxable one the IVA cuota
    in euros and the rate with its date (RD 1619/2012 art. 12). Another currency is one entry in
    `app/core/currencies.py`, one option in the form and one test.
  - Done for gastos: the same EUR/USD storage and lookup/manual flow for pre-tax service bases, safe
    amount/rate/currency edits and linked asset costs, Spanish/English guidance, EUR preview and amortization checks.
  - Still open: foreign-tax recovery/accounting, goods/customs and multi-accrual or separate-rate service cases;
    a payment entity
    and the difference between the converted amount and what actually arrives in the bank (exchange gains and
    losses, the spread), which also decides how an unpaid invoice is revalued at a quarter end; bank accounts with
    a currency, and a foreign account needs more than an IBAN (BIC/SWIFT, possibly routing details), so the income's
    copy of the account would grow beyond `payment_iban` and the invoice dropdown would offer only the accounts of
    the invoice's currency; a contact's default currency; credit notes. The libro registro export carries the euro
    equivalents (it has no currency columns) and Modelo 349 uses euro bases, as before.
  - Unverified, recorded in the design: which ECB day applies when the devengo is before the ~16:00 CET
    publication, whether the AEAT must be told the ECB rate is used, and the quarter-end revaluation for the Modelo 130.
  - The tax calculator's currency list should come from here.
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
    year-to-date ledgers for an estimate of the rest of the year; and whether the calculator takes its
    currency list from the foreign-currency invoices item above or keeps its own. Its research on the cuota
    de autónomos is shared with the tax reserve estimate in Phase 4.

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

## Phase 3a — Upload-based capture (ahead of the bot)

Most of the capture value needs no deployed backend and no third party, so it comes first, in the web app.

- A local text step: the server reads the PDF's text layer (`pypdf`), with no OCR, no LLM and no outbound call;
  scans and photos are refused with a clear reason.
- Per-provider recognizers (a recognizer is one module and a test) and a conservative generic fallback produce an
  unsaved draft gasto with a per-field state (`found`, `suggested`, `missing`, `warning`); a matching contacto
  supplies the category and other defaults. Done for gastos (Phase 1 status); issued invoices are detected and
  refused, not imported.
- The draft contract (`POST /entities/{id}/expenses/import-pdf`) is the one the Telegram bot reuses in Phase 3:
  the bot adds its own text step and feeds the same recognizers, and the Claude step below becomes the fallback for
  documents with no recognizer rather than the first resort.
- Not in this phase: OCR, any AI extraction, storing the PDF as a justificante, importing issued invoices as
  ingresos, bulk upload and duplicate detection.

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
  - **By account, by period**: statistics per IBAN for a quarter or a year. The first level is what was
    invoiced into each account (incomes grouped by `payment_iban`, from the bank accounts, see Phase 1 status): the
    account an invoice asks to be paid into, not what the account holds. The next level, planned and not
    started, is money actually received per account, which needs recorded payments that carry the account
    (see client payment reminders below; the same for gastos would need a paid-from account on the gasto).
    The balance of an account is the one the user states (see the tax reserve item below). A bank feed or
    statement import is not planned.
- **Tax calendar and filing reminders**: shows the Modelo 130, 303, 349 and 390 obligations that apply to
  the selected entity, with the relevant period, filing deadline and any earlier direct-debit deadline.
  Dates are sourced from the AEAT taxpayer calendar
  (https://sede.agenciatributaria.gob.es/Sede/calendario-contribuyente.html) and reviewed for each tax year.
  - Each obligation is tracked as upcoming → draft ready → filed, with an optional AEAT receipt number and
    filing date. If payment is due, payment is tracked separately: payment pending → paid.
  - The user is reminded before a deadline, and overdue items stay visible until marked complete. The
    reminders are messages in the notification center (below); this item is where they come from.
  - A calculated Modelo or an exported book never counts as filed automatically.
- **Tax reserve account and estimate**: one of the entity's bank accounts can be marked as the one for taxes
  (at most one per entity), and the app estimates how much should be in it for the taxes coming due.
  - Each account has a balance the user states, with an "as of" date: entered when the account is created
    (during onboarding, with the first account) and editable afterwards. The app never derives it from the
    ledgers, because a real account has movements the app does not see.
  - The estimate covers Modelo 130, Modelo 303, Modelo 100 and the monthly cuota de autónomos of the TGSS, and
    the gap is the tax account's balance minus the estimate. It is always labelled a draft estimate ("estimated
    amount due", never a recommendation of what to set aside), as the other figures are.
  - 130 and 303 come from the existing computations. For the quarter in progress they are "so far", from the
    entries already recorded, not a forecast; IVA is owed from the issue date even when the client has not paid
    (régimen general). A forecast by run-rate could follow and would be noisy.
  - The cuota changes after the first year: a reduced flat rate for the first months of the activity, then a
    cuota by net-income bracket. So it is a schedule driven by the start date of the activity (a date the app
    does not hold yet) with the monthly amount overridable by the user, not one number. The scales are
    unverified and are the same research as the tax calculator's.
  - Modelo 100 is the deferred item below: it belongs to a person, not to the entity, and its scales are
    unresearched. The estimate is therefore built in stages (130 and 303, then the cuota, then the 100), and
    each stage shows which components it includes, so a partial total never looks complete.
  - The gap feeds the notification center as a shortfall message.
- **Notification center**: an in-app inbox (a badge and a list) with the messages the app has for the user,
  starting with Modelo deadlines.
  - Messages are derived from the current state on every request, not stored, each with a stable key such as
    `deadline:303:2026-Q4`. A small table keeps only the user's state per key (dismissed, snoozed, last pushed).
    A reminder for a Modelo marked filed, or a shortfall after the balance is updated, disappears by itself.
    There is no history of past messages; that would need stored messages and a scheduler, and can be revisited
    if wanted.
  - Sources, in the order they become possible: Modelo deadlines (the tax calendar and its filing status), the
    tax reserve shortfall, overdue client payments, possible deduction hints.
  - In-app messages need no scheduler, so they do not wait for deployment. Push by email or Telegram needs a
    running scheduler and a deployed backend (Telegram also a public webhook), so it follows the VPS
    deployment; the last-pushed state prevents sending a reminder twice.
  - Open questions: whether the badge counts the user's entities together or only the selected one, and which
    channel comes first for push.
- **Client payment reminders**: issued invoices get a due date and a payment status. Upcoming and overdue
  payments show in the dashboard and in notifications, and the user can record a payment date and amount.
  The first version reminds the app user; reminders to clients can follow later. A recorded payment can carry
  the account it arrived in, which is what the dashboard's per-account figures need beyond what was invoiced.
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
