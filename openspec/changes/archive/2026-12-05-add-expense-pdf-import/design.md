# Design

## Context

See `proposal.md` for the motivation. What shapes the approach:

- A gasto is created by `POST /entities/{id}/expenses` with `ExpenseCreate` (`app/schemas/expense.py`). A foreign gasto sends `original_amount`, `exchange_rate`, `exchange_rate_date` and `exchange_rate_source` and no `base_amount`; the frontend fetches the rate (`ExchangeRates`) and the backend derives the euro base. The parser must feed that path, not bypass it.
- A contacto stores defaults for category, IVA rate, operation type, description and deductible percentage, and the create form already copies them when one is picked.
- `libro_registro.py` is the precedent for an upload: it reads `MAX_FILE_BYTES + 1` and refuses the rest.
- `pypdf` and `python-multipart` are already dependencies; `pypdf` is only used by a test today.
- The entity's tax id is `LegalEntity.nif`. The ledgers hold the counterparty's tax id, never the entity's.

What the thirteen PDFs in `ai-docs/invoice-examples/` showed, extracted with `pypdf`'s default mode (the findings are recorded in `ai-docs/expense-pdf-research.md` without any personal data):

| Kind | Documents | Notes |
|---|---|---|
| Received invoice, text layer | Anthropic, OpenAI, Apple, Digi (2 pages), ExpresHub coworking, UCBI, two marketplace sellers | No embedded XML in any file. Dates: `November 4, 2026`, `22/10/2026`, `07.04.2026`, `03 June 2026`, `17.11.25`, `Sun, 9 Nov 2025`. Amounts: `$20.00`, `16,00 €`, `€264.45`, `EUR 170.00`, `1.234,56`. |
| Payment notice | Sanitas | No IVA split, no invoice number, the same amount on two copies. |
| Bank advice of a direct debit | TGSS (CaixaBank and Santander layouts) | No provider tax id and no invoice number; the bank's name and tax id are the most prominent. |
| Issued invoice | Two, one in the standard issued-invoice template | The entity is the issuer. |

Facts that drive decisions:

- The entity's own tax id is on almost every received document, as customer.
- Text order is not reading order: Digi prints `16,00 €TOTAL FACTURA`, amount first; UCBI prints the label row `Tipo IVA Base Cuota Total` and then its values on the following lines.
- Base plus IVA differs from the printed total by one cent in at least two samples (Digi `13.23 + 2.77 = 16.00` against `13.23 × 21% = 2.78`; the chair `264.45 + 55.54 = 319.99` against `55.53`), so exact equality would raise false warnings on correct invoices.
- Anthropic and OpenAI invoice in USD with 0% tax and a reverse-charge note, worded differently (`Reverse charge applies - Customer to account for tax...` against a footnote `Tax to be paid on reverse charge basis`).
- The extracted text can contain NUL characters (seen in the Anthropic and OpenAI files).

## Goals / Non-Goals

**Goals:**

- A review-and-save flow in which nothing is ever saved by the import and nothing leaves the server.
- A wrong value is visible: a figure the parser is unsure of is flagged, never silently normalised.
- Adding a provider is one self-contained recognizer and a test, with no change to the endpoint or form.

**Non-Goals:**

- Layout-independent extraction. A provider with no recognizer gets a partial draft by design.
- Deciding accounting treatment (category, deductible percentage, asset, devengo) from document text. Those come from the user or the contacto.
- Fixing the open reverse-charge IVA self-assessment gap or the goods-from-EU treatment in the 349 (both documented elsewhere); the import returns what the document says and the existing form and reports apply as today.

## Decisions

### 1. Recognizers are pure functions over text, behind a thin PDF reader

`extract_text(bytes) -> str` (limits, `pypdf`, sanitising) is the only code that touches a PDF. A recognizer is `parse(text, context) -> ParsedDocument`, where `context` holds the entity's normalised tax id. Everything else (amount and date parsing, the consistency check, contacto matching) is plain Python on strings and decimals.

*Why:* recognizers and parsers can be tested with short synthetic strings, which matters because the real samples hold the author's NIF, address and e-mail and must not become fixtures (decision 2). A PDF-free core also lets the later Telegram bot reuse it after its own text step.

*Alternative considered:* tests that read the sample PDFs. Rejected for the personal data, and because they would pass or fail with the sample folder's presence.

### 2. Fixtures are synthetic; the sample folder is not committed

Each recognizer's test uses a text fixture that copies the real layout (label order, separators, line breaks, the jumbled lines) with invented names, tax ids, addresses and amounts. One test builds a small PDF with `fpdf2` (already a dependency) and runs it through `extract_text`, covering limits, NUL removal and the no-text case. `ai-docs/invoice-examples/` stays untracked, and its PDFs, which carry real identifiers, are not copied into specs, docs or fixtures; `ai-docs/expense-pdf-research.md` describes layouts, never values.

*Alternative considered:* committing redacted PDFs. Rejected: redacting a PDF reliably (not just covering text) is its own task, and synthetic text tests the same code.

### 3. Text extraction uses `pypdf`'s default mode

The layouts above were examined in that mode, and the recognizers are written against it, with regexes tolerant of the observed jumbling (Digi's `amount + label`, UCBI's label row then value row). `extraction_mode="layout"` is not used because nothing has been verified against it.

*Alternative considered:* `pdfplumber` for word positions, which would remove the jumbling. Rejected for now as a new dependency for a problem the consistency check and per-provider regexes already contain; it is the first thing to try if jumbling becomes the common failure.

### 4. A registry of recognizers, tried in a fixed order

Order: (1) issued-invoice detectors, (2) provider recognizers, (3) the notice recognizers, (4) the generic fallback. A recognizer claims a document with a fingerprint that is part of the provider's own identity (its legal name, its tax id, a domain), never a phrase a customer's data could contain. The response names the recognizer (`anthropic`, `generic`, ...), which makes a misrecognition visible and testable.

Recognizers carry provider constants: legal name and country. The country is `suggested`, since the document states an address, not a field. Category and deductible percentage are never set by a recognizer.

The issued-invoice detectors know two layouts: the app's own invoice PDF and the standard template whose header reads issuer then client. They match when the entity's tax id follows the issuer label. An issued invoice in any other layout is not detected; the generic fallback still excludes the entity's tax id, so it yields a draft with no provider tax id rather than the entity as provider.

*Alternative considered:* choosing the provider as the first tax id in the text that is not the entity's. Rejected on the samples: the coworking invoice lists the customer first, and the bank advices carry the bank's tax id first.

### 5. The generic fallback fills only what has an unambiguous label

It reads an invoice number after `Invoice number`, `Factura`, `N.º de factura` and the like; a date after `Fecha`, `Date of issue`, `Invoice Date`; and the currency and total only when exactly one labelled total exists. It reads a base and IVA only as a consistent triple. It never reads a provider name, because that is where it would be wrong most often; the provider comes from a matched contacto or stays `missing`.

### 6. Number and date parsing is one module with explicit rules

Amounts: strip currency symbols and codes; if both `.` and `,` appear, the last one is the decimal separator; if only one appears with exactly two digits after it, it is the decimal separator, and otherwise a thousands separator; spaces and thin spaces are thousands separators. Anything that does not parse to a number with at most two decimals is `missing`. Dates: day-first for numeric forms, two-digit years map to 2000-2099, English month names are unambiguous, and a date without a day is `missing`. A string such as `1,234` (one comma, three digits) is ambiguous, is read as thousands and gets a `warning`, since an invoice rarely prints three decimals.

*Alternative considered:* `dateutil`/`babel` parsing. Rejected: a new dependency, and `dateutil`'s month-first guess is the wrong default for these documents.

### 7. Consistency check with a ±0.02 tolerance, printed values win

The check compares base + IVA with the total in the document's currency. At most 0.02 apart passes; more flags `amounts_do_not_add_up` on the three fields. Values stay as printed. Where only a total is printed (the Sanitas notice, the bank advices) the base is `missing` and the notice recognizers set `iva_rate` suggested 0: a notice's total is not an invoice's base, so a warning says so and the user confirms.

### 8. Foreign currency stays foreign

For USD the draft returns `currency`, `original_amount` (the pre-tax base, as the existing gasto form defines it) and nothing about euros. The frontend then runs its normal lookup for the draft's date, and the backend derives the euro base when the gasto is saved. A currency other than EUR and USD is `missing` with `unsupported_currency`.

### 9. Draft contract

`POST /entities/{entity_id}/expenses/import-pdf`, multipart with one `file`, under `get_owned_entity`. The response:

- `recognized`: the recognizer id or null; `document_kind`: `invoice`, `notice`, `issued_invoice` or `unknown`.
- `values`: the `ExpenseCreate` fields, each optional, with money as strings. It leaves `exchange_rate*`, `asset` and `base_amount` for a foreign currency unset.
- `fields`: a map of field name to `{state, code?}` with the states of the spec.
- `warnings`: a list of `{code, message, fields}`; the client translates by `code`.

Rejections are `HTTPException` with `detail` `{code, message}`: `not_a_pdf` (422), `too_large` (413), `too_many_pages` (422), `no_text` (422), `unreadable` (422). The size limit is 5 MiB and the page limit 10, read in `app/core` constants; the sample files are at most 255 KB and 2 pages. The text read is also capped (about 100,000 characters) to bound regex work on a hostile file. The endpoint is a plain `def` so FastAPI runs it in its thread pool and a slow PDF does not block the loop.

The generated `schema.ts` carries the types; the field-state and code lists are enums so the frontend's maps are exhaustive.

### 10. Contacto matching and precedence

Normalise tax ids by upper-casing and removing spaces, hyphens, dots and a leading country prefix that the country table knows. A unique match by tax id; for a provider with no tax id on its document (TGSS), the recognizer's fixed name matches a contacto by case-insensitive exact name. Zero or several matches link nothing. Precedence per field: the document (`found`), then the contacto's default (`suggested`), then the recognizer's constant (`suggested`), then `missing`. The contacto query is scoped by `entity_id`, so another entity's contactos cannot match.

### 11. Frontend: a draft applied through the same path as picking a contacto

`ExpenseForm` gets an `applyDraft` that writes the draft's values into the Signal Form model, the way the contacto pick writes its defaults, so `dirty()` and `hasChanges()` already cover the unsaved-changes guard. Field marks live in one signal (`field -> state/code`), cleared per field when the user edits it. The page has an "Import from PDF" button (a visually hidden file input behind a button, with a live region for the result) on the create route only. When the form already differs from its initial state, `ConfirmDialog` asks before the draft overwrites; the draft only writes fields it has values for. A USD draft sets the currency and original amount and lets the existing lookup run; the form specs' rule to flush the lookup before stabilising applies.

The warning texts are `import.warning.<code>` keys in both catalogues; the backend `message` is a fallback for an unknown code only.

### 12. Roadmap placement

A new "Phase 3a: upload-based capture" before the Telegram phase: a local PDF text step with recognizers and the same draft contract. Phase 3's bot later feeds the same endpoint logic, and its Claude step becomes the fallback for documents with no recognizer instead of the first resort.

## Risks / Trade-offs

- **A layout changes and the recognizer reads a neighbouring number** → every recognizer ends with the consistency check; a missing label yields `missing`, never a neighbouring value; the recognizer id in the response shows which parser ran.
- **A recognizer claims another provider's document** → fingerprints are the provider's own legal name or tax id, and each recognizer has a negative test with a foreign document containing the same words in a customer address.
- **The user trusts a prefilled field** → the marks and the warning list show what was read and what was only suggested; saving still needs the user's click, and category and deductible percentage are never filled from a document.
- **Sanitas and TGSS are not invoices** → they are labelled `notice`, carry a warning, and give no base or invoice number. Whether such a document justifies the deduction is not decided here.
- **Personal data in logs and fixtures** → no document text or value is logged (a test asserts it with `caplog`), and fixtures are synthetic (decision 2).
- **Decompression bombs and huge pages** → size, page and character caps; `pypdf` errors become `unreadable`.
- **Recognizer upkeep grows with the provider list** → accepted: the user's providers are few and recurring; if the list grows, the Telegram phase's Claude step is the escape hatch.
- **An unknown issued invoice** → not recognised as issued; the draft has no provider tax id because the entity's is excluded, which the user sees as `missing`.

## Open Questions

- Whether a `layout`-mode extraction would simplify the Digi and UCBI recognizers; to try at implementation time, with no effect on the contract.
- Whether the original PDF should later be attached to the gasto as its justificante. It needs file storage and a model change, so it is a separate change; this one keeps no copy.
- Whether the user wants the notice recognizers (Sanitas, TGSS) at all; they are built because the samples were provided, as a task that can be dropped without touching the others.
