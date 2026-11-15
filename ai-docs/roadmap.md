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
delete), the Modelo 130 view with a year/quarter selector, the Modelo 303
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
address and notes (with a suggested legal mention) are recorded, and the edit dialog opens a PDF in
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

- **Tooltips with the casilla number on modelo fields**: each figure in the Modelo views shows
  which casilla of the AEAT form it goes into, so it can be copied into the Sede Electrónica
  without looking the box up. Casillas not yet verified against AEAT's instructions stay unlabelled
  rather than guessed.
- **Import a libro registro Excel file into the ledgers**: the inverse of the export. Upload the
  AEAT-format `.xlsx` that ContaSimple produces (sheets `EXPEDIDAS_INGRESOS`, `RECIBIDAS_GASTOS` and
  `BIENES-INVERSION`; a sample is in `ai-docs/excel-examples/`) and create the entity's incomes, gastos and
  bienes from its rows, so existing history can move over without retyping. Open questions for the design:
  a preview with per-row problems before anything is saved (as the export lists what it cannot place);
  duplicate handling on a re-import (the income invoice number is unique per entity; gastos have no unique
  key); mapping AEAT's `I..` / `G..` concept codes back to the ContaSimple accounts (the export's table
  goes the other way and is our judgement, so some accounts are ambiguous); recovering the operation type
  and the IVA/IRPF rates from the row's calificación, clave and amounts; and the bienes sheet, which the
  export does not write yet. Reuses the derivation knowledge in `app/services/libro_registro.py` and
  `ai-docs/libro-registro-research.md`, and should be all-or-nothing per file.
- **Add and edit ingresos and gastos on a page, not in a modal dialog**: the create/edit dialogs have
  outgrown their size (invoice details, country, contact picker, amortization choice, legal mention,
  PDF and issue actions), so adding or editing an ingreso or gasto would open its own routed page
  (`/ingresos/nuevo`, `/ingresos/:id`, and the same for gastos) with room for the whole form, and
  return to the list on save or cancel. The dialogs are deliberately not abstracted today (see
  `CLAUDE.md`), so this is a rewrite of those two forms; contacts and bienes can stay dialogs. Open
  points: how the list screens' `add` / `edit` events become navigation, keeping the current filter
  and sort when coming back, and unsaved-changes protection when leaving the page.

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

## Deferred / explicitly out of scope for now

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
