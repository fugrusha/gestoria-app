# Design

## Context

See `proposal.md` for why. The export (`add-libro-registro-export`) goes from ledgers to file columns and loses
nothing; the import goes back and several mappings are many-to-one. The one real file we have is ContaSimple's own
export (`ai-docs/excel-examples/`, 9 incomes, 47 gastos, empty bienes sheet), and it shows the app's model cannot hold
everything the file says:

- The app stores base and rate and recomputes the cuota (`Expense.iva_amount`); 7 of 47 gastos carry 29.50 where the
  app computes 29.51 (ContaSimple derived the base from the 170.00 total).
- "Gasto deducible" does not follow base x percentage: 4 gastos differ from the base, one by more than the base.
- Names are cut at 40 characters, the serie of an income is a ContaSimple literal (`Facturas normales`), a non-EU
  "tax id" may be an address, one receipt number is duplicated.
- `Income.irpf_withholding_rate` defaults to 15; a file with empty retention columns means 0.
- Nothing computes from `category` except accounts 680-682, so a default account per concept costs no figure.

Constraints from the project: tenant isolation through `get_owned_entity`, money as `Decimal` strings, the export's
pure-function-plus-thin-writer shape, an all-or-nothing file, and no model change.

## Goals / Non-Goals

**Goals:**

- A pure function from the workbook to typed rows, each carrying its warnings, plus a list of errors; the endpoint and
  the tests share it, as `build_libro_registro` serves the export.
- After a real import the 130 and 303 of the file's quarters are the file's, to the cent where the model allows, and
  where it does not the preview says by how much and on which rows.
- A second upload of the same or a longer file adds only what is new.

**Non-Goals:**

- Reading the bienes sheet, or recognising our own `GY8` rows as assets.
- Overwriting or merging into an existing row.
- Any stored trace of an import (batch id, history, undo).
- Being a general AEAT reader: only the layout of `LSI.xlsx`, as ContaSimple and our export write it.

## Decisions

**1. One endpoint, `dry_run`, stateless.** `POST /entities/{id}/libro-registro/import?dry_run=true|false` takes the
file as multipart and returns the same report in both modes; only the second saves. The client uploads twice. *Instead:*
store the parsed file between a preview call and a confirm call (needs expiry, cleanup and a place to put it); rejected
because the file is at most 4 MB and parsing it is fast. Consequence: the save recomputes, so what is saved is what the
second run reports, even if the ledger moved in between.

**2. Errors block, warnings import (confirmed).** Any error means nothing is written, in both modes (the report of
Decision 3 carries `saved: false`); a dry run answers 200 with the errors listed, a real run answers 409 with the same
report, as the export does, and a file that is not a workbook is 422 and one over 4 MB is 413. Errors: not a libro workbook (sheet or header not as `LSI`), over 4 MB, a date that is
missing or not real, an amount that is not a number, a concept, calificación, clave or NIF type outside AEAT's lists, an
income with no invoice number or the same number twice in the file, a tax id that contradicts the country under the
app's own EU-prefix rule (`vat_matches_country`), a field over the model's column limits, and a partly deductible
gasto whose IVA ratio and base ratio disagree. Warnings: a default account for the concept, an unflagged 0 % gasto given
an operation type, a cuota that differs from the app's by a cent or more, a "Gasto deducible" that differs from the base
by rounding, a name already cut at 40, a non-EU tax id that is not a VAT number, a Periodo that is not the quarter of the date
(the reconciliation uses the file's own Periodo, so the difference shows), a file-name NIF different from the
entity's. Reasons are stable snake_case ids (`date_invalid`, `cuota_differs`, ...), listed in the specs. *Instead:* skip bad rows and import the rest; rejected because a missing gasto silently changes the 130 and
the friends cannot edit the Excel.

**3. Report shape.** The response carries counts (rows read, new, already there, different), `errors` and `warnings`
as lists of `{sheet, row, reason, ...}` with a machine reason per kind (the frontend keeps one sentence per reason, as
the export's `libro.reason.*`), and `reconciliation`: per quarter, the file's own totals next to the app's figures
for the resulting ledger. The app's figures are `compute_modelo_130` and `compute_modelo_303` run on the ledger as it
would be after saving (the dry run computes them in a transaction that is rolled back, so it uses the same code as the
real reports and cannot drift from them). The file's totals are sums of its own columns: ingreso computable, gasto
deducible, base and cuota by rate. A difference is listed with the rows that explain it.

**4. Matching rows already present.** An income matches by `invoice_number` (the existing unique key); a gasto by
`(expense_date, normalised provider tax id, invoice_number, base)`, counted as a multiset: with the same key `k` times
in the file and `m` times in the ledger, `max(0, k - m)` are imported. A matching income that differs from the file in
client, amount or date is reported as `different` and left alone; no existing row is ever changed. The reconciliation
covers the resulting ledger, so a row skipped as "already there" but wrong shows up in the totals.

**5. Row to ledger values.** (Parts of this are the export's mapping read backwards; the sample is the evidence.)

- Income: `issue_date` from Fecha Expedición, `invoice_number` from `Número` (the serie is ignored, a clash between
  series surfaces as the duplicate error), client from NIF/country/name, `base_amount` from Base Imponible,
  `iva_rate` from Tipo de IVA, `operation_type` from the calificación (`S1` taxable, `S2` reverse charge, `N2` non
  subject; an exempt income has a cause the app does not store, so it imports as `exempt` with a warning), and
  `irpf_withholding_rate` from the retention column, **0 when empty** (never the model's 15 default).
- Gasto: `expense_date` from Fecha Expedición, provider from the NIF columns, `invoice_number` from the combined
  serie-number, `invoice_type` F1/F2, `operation_type` `reverse_charge` when Inversión del Sujeto Pasivo is `S`,
  `taxable` when the rate is above 0, and for an unflagged 0 % `non_subject` when F2 and `taxable` otherwise (warning).
  `deductible_percentage` is 100 when Gasto deducible is not empty and 0 when it is empty or 0; an intermediate value
  is an error only when the IVA ratio and the base ratio disagree (Decision 2), otherwise rounded to the nearest whole
  percentage with a warning.
- The fields no column feeds stay null (address, description, notes, `contact_id`, `issued_at`).

**6. Concept to account (proposed, not yet confirmed by the user).** A reverse table `CONCEPT -> account`, one account
per concept, chosen so that the export's forward table maps it back to the same concept (a test checks the round trip
for every concept the table covers). Where the forward table has no account that yields a concept the file uses (`G37`
today), either one account is added to the forward table as its source or the row falls back to the nearest account
with a warning; the user decides when the table is reviewed. Rows in the amortization concepts (`GY8`, `G27`-`G33`,
`G38`) import as gastos in 680-682 with `operation_type` non-subject so the 303 ignores them; they are not assets.

**7. Contacts (proposed).** The import never creates a contact. When a contact of the entity has the same tax id, the
row's `contact_id` points to it; the row keeps its own copied name and tax id, as every ledger row does.

**8. Parsing.** `openpyxl` in read-only, `data_only` mode over the two sheets, by header text and position from the
export's column table (one place to fix a layout change). Cell values arrive as numbers, dates or text; money goes
through `Decimal(str(value))` and rounds to the cent, so the sample's float noise does not leak. The file is limited
to 4 MB (AEAT's limit and the export's) before parsing; sheets other than the two are ignored; the receipt number and
the activity columns are read only for checks, never stored.

**9. The screen.** A view under "Exportar" with a file input, then the dry-run report: counts, errors and warnings
with a sentence per reason, and the reconciliation table; "Import" is enabled only with no errors and posts the same
file with `dry_run=false`. The text says to use a new entity for a first migration. After a save the view shows the
final counts and links to the ledgers.

## Risks / Trade-offs

- [The reverse account table is judgement, like the forward one] -> only cosmetic for reports (nothing computes from
  the category except 680-682); the table is one reviewed edit and a test pins the round trip.
- [A cent of difference in the 303 on rows like the sample's 7] -> not hidden: the reconciliation lists the rows and
  the difference; no cuota override is added (see the proposal).
- [No undo] -> the first migration goes into a fresh entity, whose deletion is the escape; follow-up imports add few
  rows that the preview shows first. "Undo an import" is listed as deferred.
- [Opening the workbook of an upload] -> size limit before parsing, read-only mode, no macros read (`.xlsx` only), and
  the `.xlsx` is parsed in memory, never written to disk.
- [A gasto identical in all four key fields but genuinely new] -> the multiset count imports it when the file has more
  copies than the ledger; a ledger with more copies than the file never causes a deletion.
- [Only one real file as evidence] -> the friends' files may carry IRPF retentions, recargo de equivalencia or cash
  criterion columns; the first two are read where the app has a field (retention) or refused with a reason (recargo,
  criterio de caja), so nothing is silently dropped.

## Migration Plan

No schema change, so nothing to migrate or roll back. `openpyxl` becomes a runtime dependency in
`backend/pyproject.toml`. Deploying is the usual release; the endpoint writes only through the same ledger inserts as
the existing create endpoints.

## Open Questions

- The exact copy of the "use a new entity for a first migration" notice and where the Importar entry sits in the nav
  (decided with the view's spec).
