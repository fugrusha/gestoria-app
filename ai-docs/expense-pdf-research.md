# Expense PDF import: what the sample layouts showed

Research note for `openspec/changes/add-expense-pdf-import/`. It records what was **verified by reading
the text of thirteen real PDFs** with `pypdf`'s default mode (`extract_text()`), and how. It holds layouts,
formats and quirks only: no value, name, tax id, address or e-mail from the files, which stay untracked in
`ai-docs/invoice-examples/` (they carry the owner's own identifiers). The fixtures under `backend/tests/`
are synthetic strings that copy these layouts.

Method: each file was extracted with `pypdf`, the text read, a recognizer written against the observed label
order, then every file run through the registry with a scratch script (not committed) and the recognizer
chosen, each field's value and state and the warnings compared with the PDF. The extracted-text copies made
for that were deleted afterwards.

## 1. What every file has

- **A text layer, and no embedded XML** (no Facturae, no ZUGFeRD) in any of the thirteen. Nothing here needs
  OCR; a scan has no text layer and is refused as `no_text`.
- **The customer's tax id is printed on every received invoice** (a customer block), so "first tax id in the
  text" is wrong; the entity's own id must be excluded and the provider's read by layout.
- **NUL characters** appear in the extracted text of the Anthropic and OpenAI files; `extract_text` strips
  control characters.
- **Text order is not reading order.** See section 3.

## 2. Number and date formats by provider

| Layout | Amounts | Dates |
|---|---|---|
| Anthropic, OpenAI | `$20.00 USD` | `November 4, 2026` (a billing period glued as `Nov 4Dec 4`) |
| Apple | `114,88` | `07.04.2026` |
| Digi | `16,00 €` | `22/10/2026` |
| ExpresHub (coworking) | `EUR 140.50` | `03 June 2026` |
| UCBI | `80,00 €` | `01.09.2026` |
| Marketplace seller, layout A | `€264.45` | `17.11.25` (two-digit year) |
| Marketplace seller, layout B | `€16.99` | `Sun, 9 Nov 2025, 15:48 MET` |
| Sanitas notice | `184,04` | a compact `ddmmyy` pay-by date; the letter's "month of year" is not a date |
| Santander advice | `88,56` | `29-05-2026` |
| CaixaBank advice | `88,56` | `30.09.26` |
| Standard issued-invoice template | `10 375,80` | `17.09.2026` |

So both decimal conventions, a space as thousands separator, a currency symbol before or after, and day-first
dates with `.`, `/` or `-`, two- or four-digit years and English month names occur in the samples. No sample
prints a month and year only as an invoice date.

## 3. Jumbling quirks the recognizers tolerate

- **Digi** prints each amount *before* its label (`13,23 €IMPORTE (base imponible)`).
- **UCBI** prints the label row `Tipo IVA Base Cuota Total`, then the values on the following lines (the rate and
  base, a blank line, then the cuota and the total).
- **Apple** prints the table's label row, then its values, then `Precio total (incl. IVA) EUR`.
- **Marketplace layout A** splits the order id across lines and puts customer and seller fields on shared lines
  with full-width colons and double spaces; layout B has no invoice number.
- **CaixaBank** prints the amount twice (at the end of the debit row and alone on a line) and glues words
  together; the bank's name and tax id are the most prominent text and are never the provider.
- **Sanitas** repeats one receipt row on the customer's and the bank's copy.

## 4. Amounts that differ by a cent

Two samples print a total one cent away from base plus a rate-derived IVA (base + printed IVA = total, while
base × rate rounds to another cent). So base + IVA is compared with the total with a **±0.02** tolerance
and printed values always win; exact equality would flag correct invoices. No sample trips the check.

## 5. Currency, tax and reverse charge

- Anthropic and OpenAI invoice in **USD at 0 % tax**, so the draft carries the currency and the pre-tax amount
  and no euro figure; the existing rate lookup and the backend's derivation apply.
- The reverse-charge wordings differ: Anthropic prints `Reverse charge applies - ...` and a footnote
  `Tax to be paid on reverse charge basis`; OpenAI prints **only the footnote**. Either one sets the operation
  type to reverse charge.
- Apple's provider is Irish by address but prints a Spanish-prefixed tax number and charges Spanish IVA, so the
  recognizer returns country `ES` (an EU country other than Spain would make `ExpenseCreate` refuse the
  Spanish-prefixed id when saved).

## 6. Documents that are not invoices

- **Sanitas**: a letter followed by two copies of a receipt row. No IVA split, no invoice number. The only full
  date is the pay-by date, so `expense_date` is *suggested*, not found.
- **TGSS cuota advices** in two bank layouts (Santander: labelled `Fecha:`, `Moneda:`, `Importe de operación:`;
  CaixaBank: a columnar table with a debit row and no currency). No provider tax id and no invoice number.
- All three are `notice`: base missing (never derived from the total), `iva_rate` suggested 0, and the
  `not_an_invoice` and `total_only` warnings. Whether such a document justifies the deduction is not decided
  here.
- **One TGSS file is RC4-encrypted with an empty user password.** `extract_text` treats any encrypted file as
  `unreadable` (the spec's "encrypted" scenario), so that real file gets a 422 today. Opening with the empty
  password would read it, but that departs from the spec, so it is left as an open decision.

## 7. Issued invoices

Two of the samples are invoices from the standard issued-invoice template (issuer header, then client). They are
issued by two different people: for the owner's entity one is an issued invoice and the other is another
issuer's invoice, which is correctly *not* detected as issued (it falls to the generic reading, which finds
nothing). Running with the other person's tax id as the entity detects that one instead. The app's own invoice PDF
layout is not among the samples; it is covered by generating one with `app/services/invoice_pdf.py` in the test.

## 8. Not verified

- Other layouts of the same providers (a new template, a different language, a credit note).
- `pypdf`'s `layout` extraction mode, which might simplify Digi and UCBI.
- A provider whose legal name starts a customer's address line would be claimed by that provider's recognizer
  (mid-line mentions are tested as negatives).
- Which accounting treatment (category, deductible percentage, devengo) applies to any provider: never read from
  a document.
