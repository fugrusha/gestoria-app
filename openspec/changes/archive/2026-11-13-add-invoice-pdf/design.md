# Design

## Context

`Income.invoice_number` is a `String(50)` with no uniqueness; the income dialog requires it and prefills nothing. `Income` has one `base_amount`, one `description` and computed IVA, IRPF and total; there is no client address or notes. Contacts are copied into a new income, never joined (see CLAUDE.md), and `contact_id` is only a pointer. Entity-scoped routes sit under `/entities/{entity_id}/...` behind `get_owned_entity`. The bearer token is in `localStorage` and added by an interceptor, so the browser cannot fetch a protected PDF with a plain link. Tests run on SQLite without FK enforcement. See proposal.md for scope and `ai-docs/invoice-examples/` for the layouts.

## Goals / Non-Goals

**Goals:**
- The number is suggested, editable and unique, and never silently changes.
- The PDF is produced from exactly the figures the backend already computes; nothing is recomputed in the browser.
- The renderer is a pure function of an income and its entity, testable without HTTP.

**Non-Goals:**
- No locking of an issued invoice and no VeriFactu fields (hash, QR, chain). An issued invoice carries only the `issued_at` stamp and a warning on edit. This is deliberate and has an end date: from 1 Jul 2027 a PDF produced by this app is probably within the VeriFactu mandate; the roadmap defers that and says to revisit well before then.
- No new columns on the Modelo computations.

## Decisions

**The suggestion is computed, not stored.** `GET /entities/{id}/incomes/next-number?issue_date=YYYY-MM-DD` takes the entity's numbers matching `^YY\d{4}$` for the date's year, parses the digits, and returns the maximum plus one zero-padded to four digits, or `YY0001`. There is no counter table to fall out of step with manual edits. Deleting a middle number leaves a permanent gap; deleting the highest makes it suggestible again. The route is declared before `/{income_id}`, or `next-number` would be read as an id.

**Uniqueness is a database constraint plus a friendly check.** A unique constraint on `(entity_id, invoice_number)` is the guarantee; the endpoints also look for an existing row first (excluding the income being edited) to return a clear 409, and map `IntegrityError` to the same 409 for a race. The number is trimmed by the schema so `260001 ` and `260001` cannot both exist. Alternative: a check only, no constraint. Rejected: it fails under two concurrent requests. The migration aborts with the list of duplicates if any exist; renumbering a filed invoice is never automatic.

**The frontend prefills, the API does not assign.** `invoice_number` stays required in the API; the dialog calls next-number on open and again when the issue date's year changes, unless the user has edited the field. The unique constraint covers two tabs.

**Client address and notes are plain nullable `Text` columns on `Income`, and `address` on `Contact`**, copied at pick time like the other client values. A contact rename or address change never alters a past invoice's stored client address, though the *issuer* block is read live from the entity (accepted drift).

**The PDF route is `GET /entities/{id}/incomes/{income_id}/pdf`** (`application/pdf`, `Content-Disposition: inline` with the invoice number as filename), behind the same ownership checks as other income routes: another entity's income is 404. Rendering lives in `services/invoice_pdf.py` as `render_invoice(income, entity) -> bytes`. The PDF library is chosen at implementation from the pure-pip options (`fpdf2`, `reportlab`) so `make setup` needs no system libraries; WeasyPrint is out because it needs pango. Whichever is used must embed a bundled Unicode font (an OFL-licensed one, shipped in the package), since the standard PDF fonts cover only Latin-1 and client names can be in any script.

**Layout follows the example invoice**: title, issuer and client blocks, number and date, "Payment: bank transfer" with the IBAN, a one-row table (quantity 1, description, price, total), then base, IVA line, IRPF withholding line only when the rate is above zero, total, and the notes block. Labels are fixed English strings in the backend, outside the frontend i18n catalogue. The issuer's VAT number is derived as `ES` + NIF; optional values that are empty (address, email, phone, IBAN, client address) are left out, not printed as blanks, and do not block the download.

**The suggested legal mention lives in the frontend**, in one small table keyed by operation type and client country, because the dialog applies it. The PDF only prints `notes` as stored. The dialog replaces notes with a new suggestion only while they are empty or equal the previous suggestion, so an edited sentence is never overwritten. It runs in the create dialog and, on a change of operation type, country or tax id, in the edit dialog; opening an old income does not touch its notes. The sentences come from `ai-docs/invoice-legal-research.md`:

| Case | Suggested sentence (English) | Basis |
|---|---|---|
| `non_subject`, client country an EU member other than ES | "Reverse charge (Inversión del sujeto pasivo). VAT not charged: services supplied to a business established in another EU Member State; place of supply is the customer's establishment (art. 69.Uno.1.º Ley 37/1992; art. 44 Directive 2006/112/EC). The recipient is liable for the VAT (art. 196 Directive 2006/112/EC). Customer VAT no.: {tax id}." | LIVA 4.Uno and 69.Uno.1.º; Directive 44, 196, 226(11a); RD 1619/2012 6.1.m |
| `non_subject`, client country outside the EU | "Not subject to Spanish VAT: services supplied to a business established outside the European Union; place of supply outside the Spanish VAT territory (arts. 4 and 69.Uno.1.º Ley 37/1992)." Never the reverse-charge wording. | LIVA 4.Uno and 69.Uno.1.º |
| `exempt` | "VAT-exempt transaction." The user adds the article. | RD 1619/2012 6.1.j |
| `taxable`; `reverse_charge`; `non_subject` with country ES or none | none | a domestic reverse charge needs the specific art. 84.Uno.2.º letter, which the app cannot guess |

The Spanish mention «Inversión del sujeto pasivo» is printed beside "Reverse charge" because RD 1619/2012 6.1.m is worded in Spanish and the research could not confirm the English phrase alone suffices. It is the only Spanish text in the suggestions; every sentence is otherwise English, and there is no Spanish version of any sentence. If the client tax id is empty the EU sentence ends without the number. Retention wording is not suggested: no text requires the invoice to mention it, and the user can type it in the notes.

**The PDF is fetched as a blob through `HttpClient`** (interceptor attaches the token), turned into an object URL, opened in a new tab, and revoked afterwards. In the edit dialog the button is disabled while the form has unsaved changes, with a hint to save first, because the backend renders stored data. Alternative: render from the unsaved form, which would need a second code path computing amounts and is rejected.

**Formats follow the existing template; the VAT line does not copy its "IVA 0%".** Amounts print in the Spanish format (`855,00`, thousands with a dot) and dates as `DD.MM.YYYY` (`31.07.2026`), while every label is English. A taxable income prints its VAT line with the rate and amount; a taxable income at rate 0 prints `VAT 0 %` / `0,00`, since it really is a taxable operation at zero rate. An exempt, non-subject or reverse-charge income prints `VAT not applicable` instead, with no rate and no amount, whatever rate is stored on it: a 0 % rate describes a taxable operation, and RFACT 6.1.g and 6.1.h ask for rate and cuota only "en su caso" (research note, section 5). The notes carry the reason. Formatting is done in the backend from the decimal strings it already holds, never through floats.

**The PDF button is only in the edit dialog.** The create dialog has no PDF button: the user saves the income, then reopens it to get the PDF. This keeps one rule (the PDF always reflects a saved income) and no combined save-and-render path.

**Issuing is an explicit stamp, not a lock.** `Income.issued_at` is a nullable UTC timestamp, returned on read and never accepted on create or update. `POST /entities/{id}/incomes/{income_id}/issue` sets it to now when it is null and otherwise changes nothing (200 either way, behind the usual ownership checks); no endpoint clears it, because an issued invoice is rectified or annulled, not un-issued (RFACT 14 and 15). Existing incomes stay null, meaning issued outside the app. Downloading a PDF does not issue, so the user can fetch one to check it. The edit dialog (not the create dialog) shows a "Mark as issued" button, disabled with the same unsaved-changes hint as the PDF button because the stamp refers to the saved income. Its tooltip says it cannot be reverted, and choosing it opens a plain confirmation that says the same and focuses Cancel, as `DESIGN.md` prescribes for confirmations; the confirmation exists because a tooltip is not seen on a touch screen. Once issued, the button gives way to an "Issued on DD/MM/YYYY" badge (the date part of the UTC timestamp, by string) and a notice that editing the income does not change copies already sent. Nothing is locked: locking without a rectifying-invoice flow would leave a typo uncorrectable and would break the ledger, whose rows feed Modelo 130 and 303. Alternative: stamp on the first PDF download. Rejected: previewing a PDF would issue the invoice.

## Risks / Trade-offs

- [Wrong legal wording on a document sent to clients] → the sentences above are taken from primary sources in the research note, which also finds the current template's sentence (art. 21, "intracomunitaria exenta", "inversión del sujeto pasivo") wrong for a UK client and wrong in basis for an EU client. Items the research marks UNVERIFIED, for example whether the reverse-charge mention must be printed on a non-subject EU service invoice, are listed there as questions for a gestor; the sentences are suggestions the user can edit.
- [An invoice should be rectified, not edited, once issued (RD 1619/2012 art. 15), and a duplicate number cannot be reused after annulment] → there is no locking here, so an issued invoice can still be edited and re-downloaded; `issued_at` records that it was issued and the dialog warns on edit; locking and rectification wait for the VeriFactu work.
- [A PDF alone stops satisfying the duty for invoices to businesses seated in Spain from 06/10/2028 (mandatory e-invoicing, RD 238/2026), and the billing-software rules (RD 1007/2023) apply to IRPF activity before 1 July 2027; the research could not confirm whether a self-built single-user tool is covered] → out of scope; this change serves invoices to clients where a PDF still suffices and does not extend the app's VeriFactu position. Dates and open points are in the research note.
- [Art. 6.1.f asks for the data needed to determine the base, and 6.1.i for the operation date when it differs from the issue date; a one-line "services under contract" description is thin] → no new field; the description and notes can carry the period.
- [A mention suggestion is not shown for an old income until its operation type, country or tax id is changed] → accepted; the user can type the notes.
- [An issued invoice can be edited afterwards and its re-download differs] → accepted; the stamp and the edit notice make it visible, and there is no lock until the VeriFactu work.
- [The "Issued on" date is the UTC part of the stamp, so near midnight it can differ by a day from the date in Spain] → accepted; the stamp itself is exact.
- [A mistaken "Mark as issued" cannot be undone] → the confirmation and the tooltip say so; the stamp changes no amount, report or permission, so a wrong one is harmless.
- [Unique constraint blocks the migration on existing duplicates] → the migration reports them and stops; the user fixes them by hand.
- [SQLite tests enforce the unique constraint but not FKs] → uniqueness is testable in the suite; nothing else here relies on FK enforcement.
- [A bundled font and a PDF library enlarge the backend] → acceptable for one personal tool; no system packages.
- [`YYNNNN` overflows after 9999 invoices in a year] → not handled; irrelevant for one autónomo.

## Open Questions

None that would change the specs. The legal questions the research could not settle (listed in `ai-docs/invoice-legal-research.md`, "Open questions for a gestor") do not block the build, because the sentences are editable suggestions.

Safe to settle during implementation: the exact PDF library and font, the new-tab versus download behaviour, the filename, and the issue date's default in the create dialog (the number is suggested for the current year until a date is chosen).
