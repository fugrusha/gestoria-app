# Proposal

## Why

Invoices are issued from a spreadsheet template and then typed into the Libro de Ingresos, so the invoice number is entered by hand and the same data lives in two places. The goal is to create the factura in this app and download a PDF of it to send to the client, which is the part of ContaSimple's job still missing. `ai-docs/invoice-examples/` holds the current invoice (one line, bank transfer, a legal mention at the bottom) and a workbook of other layouts that this change follows for the one-line case.

## What Changes

- **Invoice numbers.** The number stays an editable text field, but the form is prefilled with the next one: `YYNNNN`, where `YY` is the last two digits of the **issue date's year** and `NNNN` is the highest existing number of that shape plus one (`260001`, `260002`, ..., or `YY0001` when there is none). Changing the issue date to another year re-suggests unless the number was typed by hand. Numbers of any other shape are ignored by the suggestion.
- **Numbers are unique per entity.** A second income with the same number in the same entity is refused with 409, on create and on edit (an income keeping its own number is not a duplicate). The migration checks existing rows for duplicates and stops with a list rather than renaming anything.
- **New income fields:** `client_address` (free text, several lines, copied from the contact like the other client values) and `notes` (free text, "Observaciones", printed under the table). The contact gets the same address and the contact picker copies it into a new income.
- **A suggested legal mention.** When the operation type is not taxable, the income dialog prefills `notes` with an English sentence for that type (for example the place-of-supply wording for a non-EU business client). It is suggested only while the notes are empty or still the previous suggestion, and is always editable. The sentences come from `ai-docs/invoice-legal-research.md` and are listed in design.md. They are in English, the one exception being the Spanish legal term «Inversión del sujeto pasivo» printed beside "Reverse charge" in the EU sentence (RD 1619/2012 6.1.m is worded in Spanish). There is none for taxable, domestic reverse charge, or a non-subject operation with a Spanish or unknown client.
- **PDF.** `GET /entities/{id}/incomes/{income_id}/pdf` renders the invoice in the backend: English labels, one line, EUR, amounts and dates in the template's Spanish formats (`855,00`, `31.07.2026`), following the example's layout: issuer and client blocks, number and date, payment by bank transfer with the IBAN, the line, base, a VAT line (rate and amount for a taxable income; the words "VAT not applicable", with no rate and no amount, for an exempt, non-subject or reverse-charge one), IRPF withholding when there is one, total, and the notes. It uses the entity's *current* details, so a re-download after an address change differs from an earlier one (accepted). Names in any script render, via an embedded Unicode font.
- **Dialog button.** The edit income dialog gets a PDF button that works on the saved income; the create dialog has none (save, then reopen). The frontend fetches the PDF through the interceptor (the bearer token is not sent by a plain link) and shows it in a new tab.
- **Issued stamp.** An income gets a nullable `issued_at` timestamp, empty for every existing income (meaning issued outside the app). The edit dialog gets a "Mark as issued" action, whose tooltip says it cannot be reverted and which asks for a confirmation saying the same. `POST /entities/{id}/incomes/{income_id}/issue` sets the stamp once and keeps the first value on a repeat; nothing clears it. An issued income shows an "Issued on" badge and a notice that editing it does not change copies already sent. The stamp locks nothing and enters no Modelo computation; it is the seam for the VeriFactu work.

Not changed: VeriFactu and any locking (an issued invoice can still be edited and re-downloaded), invoice series, rectifying and simplified invoices, several lines per invoice, a Spanish or bilingual PDF, a client-visible due date, a logo, sending by email, and the Modelo computations (the new fields do not enter them).

## Capabilities

### New Capabilities
- `invoice-numbering`: the suggested next number for an entity and issue-date year, and uniqueness of the number within an entity.
- `invoice-pdf`: the PDF of an income: which data it prints, its layout rules, how missing optional data and non-taxable operations appear, and access control.

### Modified Capabilities
- `ledger-entries`: an income carries a client address, notes and an issued stamp set by a dedicated action.
- `contacts`: a contact carries an address.
- `web-income-ledger`: the dialog prefills the number, offers the address and notes (with the suggested mention), has the PDF button, and has the Mark as issued action with its confirmation, badge and edit notice.
- `web-contact-ledger`: the contact dialog has the address field.

## Impact

- Backend: `models/income.py` and `models/contact.py` (new columns including `issued_at`, a unique constraint, one Alembic migration with the duplicate check), schemas, `api/v1/endpoints/incomes.py` (next-number, pdf and issue routes, the first two declared before `/{income_id}`; 409 handling), a new `services/invoice_pdf.py`, a bundled font file, a PDF library dependency in `pyproject.toml`, and tests including the SQLite-only caveat for the constraint.
- Frontend: the income dialog and its spec, the contact dialog and picker, `incomes-data`, a blob download helper, the regenerated `src/app/api/schema.ts`, both i18n catalogues and Spanish-language specs.
- Docs: AGENTS.md (new fields, numbering, the PDF's place next to the deferred VeriFactu) and the roadmap's "Next up" list. `ai-docs/invoice-legal-research.md` already exists.
- Existing backend tests that create several incomes with the same number in one entity (for example the Modelo 349 helper's default `"N"`) must give each its own number, because the number is now unique.
- Depends on `add-entity-settings` for the issuer's address, email, phone and IBAN.
- Fiscal and legal basis: `ai-docs/invoice-legal-research.md`. It finds that the current template's "intracomunitaria exenta, art. 21 ... inversión del sujeto pasivo" sentence is wrong for a UK client (a service to a non-EU business is not subject under art. 69.Uno.1.º LIVA) and wrong in basis for an EU client; several points stay UNVERIFIED and are questions for a gestor. It also records that mandatory e-invoicing to Spanish business clients starts for most businesses on 06/10/2028 and that the billing-software (VeriFactu) rules reach IRPF activity before 1 July 2027, both outside this change.
