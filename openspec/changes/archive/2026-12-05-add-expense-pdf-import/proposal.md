# Proposal

## Why

Every gasto is typed by hand from a provider's invoice, even though the invoices a user keeps are mostly digital PDFs with a text layer, from a few recurring providers. ContaSimple gates this extraction behind a paid plan, and replacing that gap is part of the mission (`ai-docs/mission.md`, "Frictionless capture"). The roadmap puts it in Phase 3 behind a Telegram bot and the Claude API, which needs a deployed backend and sends invoice contents to a third party. Most of the value is available sooner and locally: read the PDF's text on the server, recognise the provider, and prefill the new-gasto form for the user to review.

Thirteen real PDFs in `ai-docs/invoice-examples/` (eleven received documents and two issued invoices) show what the parser faces: all have a text layer, none embeds an XML, the layouts and the number and date formats differ by provider, and three of the received ones are not invoices at all (see `design.md`).

## What Changes

- Add an authenticated, entity-scoped endpoint that takes one PDF and returns an **unsaved draft** gasto, in the shape the create form already submits, with a per-field state (`found`, `missing`, or `warning` with a reason). It stores nothing, not even the PDF.
- Extract text locally with `pypdf` (already a dependency). No LLM, OCR or other external call; scans and photos are rejected with a clear message.
- Identify the provider with **per-provider recognizers** (Anthropic, OpenAI, Apple, Digi, ExpresHub coworking, UCBI, the Amazon-style Chinese seller layout, Sanitas, TGSS) and fall back to a conservative generic recognizer that fills only what it can read safely.
- Never take the entity's own tax id for the provider. When the entity is the issuer, the document is an issued invoice: return a warning and no draft instead of a wrong gasto.
- Parse amounts and dates in the formats the samples use, check that base plus IVA matches the total within ±0.02 EUR (printed values win), and keep a foreign invoice in its own currency (USD) so the existing rate lookup and euro derivation apply.
- Match the provider to one of the entity's contactos by tax id (or by the recognizer's fixed name when the document has no tax id) and prefill the contacto's defaults (category, operation type, deductible percentage, IVA rate, description) the way picking the contacto does.
- Add an "Import from PDF" action to the create-gasto page that fills the form, highlights missing and warned fields, and leaves saving to the existing form.
- Record the item in the roadmap as upload-based capture ahead of Phase 3, reusing the extraction later for the Telegram bot.

**Out of scope:** scanned PDFs, photos and OCR; any AI-assisted extraction; the Telegram bot; storing the PDF as an attachment (justificante); importing issued invoices as ingresos; bulk or multi-file upload; user-defined recognizers (they live in code); detecting duplicates of an existing gasto; changing how a gasto is saved, its IVA treatment or any report.

## Capabilities

### New Capabilities

- `expense-pdf-import`: reading a provider invoice PDF into an unsaved gasto draft: upload limits and tenancy, local text extraction, recognizers, field parsing and consistency checks, issued-invoice detection, contacto matching and defaults, and the per-field states returned.

### Modified Capabilities

- `web-expense-ledger`: the create-gasto page offers an import from PDF that prefills the form, shows each field's state, keeps everything editable and saves through the existing create flow.

## Impact

- Backend: new `app/services/expense_pdf/` package (text extraction, field parsers, recognizers), a schema for the draft, and one endpoint under `/entities/{entity_id}/expenses/` using `get_owned_entity`; no model, migration or dependency change (`pypdf` and `python-multipart` are present).
- Frontend: the create-gasto page and form, an API wrapper, regenerated `src/app/api/schema.ts`, Spanish and English wording; no change to the edit or copy flows.
- Tests: recognizers against the sample PDFs (kept out of the repository's personal data, see design), parser unit tests, tenancy and limits at the endpoint, form behaviour.
- Docs: `backend/AGENTS.md`, `frontend/AGENTS.md`, a research note `ai-docs/expense-pdf-research.md`, and the roadmap.
