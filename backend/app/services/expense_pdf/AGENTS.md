# AGENTS.md — expense PDF import

Paths are relative to `backend/` unless they start with `ai-docs/` or `openspec/`. The rest of the backend is in
`backend/AGENTS.md`.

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
