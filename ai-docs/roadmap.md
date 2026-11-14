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
EU businesses: incomes record an optional client country, and the quarter's
operators are listed with a "to review" list for incomes that cannot be placed
(see `openspec/changes/add-modelo-349/`).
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
Groundwork for the Phase 2 Libro Registro export: a gasto records the provider's invoice number, country and
invoice type (F1/F2), and the legal entity its activity code and type, the one set of AEAT row fields that could
not be derived (see `openspec/changes/add-aeat-ledger-fields/`). The export itself, `add-libro-registro-export`,
follows and waits for a test import in the Sede to settle how EU services are qualified (`N2` or `S2`).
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
- Fixed, AEAT-aligned expense-category picklist (mirroring ContaSimple's
  categories) from day one — not freeform text to be re-bucketed later.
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
- **Extend the gastos and ingresos lists with ContaSimple's codes**: load the codes ContaSimple
  assigns to its gastos and ingresos (from its export) and show them as columns in the two lists, so
  the old and new records can be matched row by row. Which codes (per-row reference, category or
  income-type codes) and how they are loaded (one-off import or stored column) is still to be settled
  against a real ContaSimple export.

## Phase 2 — AEAT export upgrade + AI assistant

Two independent tracks, same phase:

- **AEAT Libro Registro Excel export**: generate AEAT's own normalized
  Excel schema for the Pre303/Pre130 "Importar libro de registro" import
  button, auto-filling the declaration form. Confirmed viable for the
  author's regime (IVA régimen general, not under SII or cash-criterion).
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

- Modelo 100 (annual IRPF return). The activity figures already exist in the
  year-end Modelo 130; a first step would be an annual summary of the economic
  activity laid out for Renta WEB, which needs a record of the Modelo 130
  payments actually filed (today they are recomputed). A full IRPF calculation
  (personal circumstances, regional scales, deductions) stays out of scope.
- Modelo 349 beyond services provided: purchases of services (key I), goods,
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
