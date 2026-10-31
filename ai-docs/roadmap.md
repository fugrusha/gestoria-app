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
creation, the gastos, ingresos and bienes (assets) ledgers (list, add, edit,
delete), the Modelo 130 view with a year/quarter selector, the Modelo 303
view (same selector; devengado in fixed 4/10/21 % rows, soportado as one
base and cuota) and the Modelo 390 annual view with each quarter's result.
Asset amortization feeds Modelo 130 (per-asset method: monthly, quarterly or full
year in the acquisition year, capped at cost). Still missing: real
deployment to a VPS. Known gaps behind the IVA views: the 303 does not carry
negative results forward and ignores IVA on investment goods, and the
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

- Automated AEAT amortization-coefficient tables (manual entry is enough
  for Phase 1; revisit once the core ledgers are solid).
- VeriFactu-compliant certified invoicing (autónomo mandate starts
  1 Jul 2027 — revisit well before that date, not now).
- SII integration (doesn't apply — large-business-only regime).
- WhatsApp ingestion (only revisit if friends using the app specifically
  refuse to use Telegram).
- Opening this up beyond invite-only friends/family.
