# Design

## Context

See `proposal.md` for why and `specs/` for the behaviour. The format facts are in `ai-docs/libro-registro-research.md`,
read from AEAT's design workbook (`ai-docs/aeat-design/LSI.xlsx`); this change adds one more primary source, AEAT's
"Traslado Libros a Casillas 130" workbook (specification of how Pre130 turns the books into casillas), read on
2026-11-15 from
`https://sede.agenciatributaria.gob.es/static_files/Sede/Tema/IVA/Fact_registro/Libros_registro/Traslado_Libros_a_Casillas_130.xlsx`.
It shows that casilla [01] sums "Ingreso computable" of the income sheet and casilla [02] sums "Gasto computable" of
the expense sheet over the concepts `G01`...`G48`, `GY4` and `GY8` (including every amortization concept `GY8`,
`G27`-`G33`, `G38`), excluding invoice type `F3` and claves outside `01 02 03 05 08 09 12 18 19`, cumulative from
1 January to the end of the quarter, a row falling in the quarter of its operation date or, with none, its issue date.
It reads no bienes sheet. That settles research open item 1.

State of the code that shapes the approach:

- Every figure comes from `Income`, `Expense` and `Asset` rows. `reports.py` already loads entries by quarter,
  computes asset amortization with the pure `year_to_date_amortization`, and knows which gastos an asset points at
  (`_expenses_with_an_asset`). Modelo 349 already has the pattern "derive from the ledger, list what cannot be placed,
  never count it" (`_classify_349`, `Modelo349ReviewReason`).
- The invoice PDF is the precedent for a rendered document: a pure-ish service returning bytes, an endpoint returning
  `Response` with a content type, and a frontend that fetches a blob through the interceptor.
- `Expense.provider_country`, `invoice_type`, `invoice_number` and the entity's `activity_code`, `activity_type` and
  `iae_epigrafe` exist and are nullable, never backfilled (`add-aeat-ledger-fields`). Accounts are `ExpenseCategory`
  and `IncomeCategory` (`use-contasimple-accounts`), "not yet translated to AEAT's concept codes".
- The sample file `ai-docs/excel-examples/` is ContaSimple-style output the author has edited in Excel. It is
  evidence of the layout and cell types, not of what AEAT accepts.

## Goals / Non-Goals

**Goals:**
- A file whose Pre130 totals equal the app's Modelo 130 ingresos and gastos, with a way to see it before filing.
- Derivation that is a pure function of the ledgers, so it is testable without a workbook and reusable by a later
  Modelo 100 export (the same books feed Renta WEB).
- Every unplaceable entry named, never altered, never dropped.

**Non-Goals:**
- No bienes sheet, no change to a ledger column, no migration, no change to a Modelo computation.
- No validation of the file against AEAT inside the app (AEAT's validation service is a manual step).
- No "partial" file: either the whole period is placeable or no file.

## Decisions

**1. Three layers: derive rows, review rules, write the workbook.** `app/services/libro_registro.py` turns the
period's ledgers into typed row objects (one per sheet row, fields named after AEAT's columns) plus a list of review
items; a small writer module turns rows into a workbook. The derivation never touches a library. This is what makes
the reconciliation test cheap and a second consumer (Modelo 100) possible. An entry that raises any review reason
produces no row, so a file is either complete or not built. Alternative: build the workbook directly while iterating
the ledgers, rejected because the rules (identification, qualification, numbering) are the bulk of the work and need
tests that do not open a file.

**2. XlsxWriter writes, openpyxl only reads back in tests.** The file is written once, never edited, and XlsxWriter
writes merged headers, number formats and real dates without a template. openpyxl is a dev dependency for tests that
open the result. Alternative: fill AEAT's blank template with openpyxl. Rejected for now: the importer's tolerance of
the template's layout is unverified either way, and a bundled template adds a licensing and staleness question.
Decision 8 keeps the header definition in one table so a layout fix is one edit.

**3. Amortization is gasto rows, one per asset per changed quarter.** Source: the 130 workbook above. Concept `GY8`
(the generic depreciation concept: AEAT allows it in place of `G27`-`G33`, and the app has no asset type to choose a
finer one). Row amount = year-to-date amortization at the quarter minus at the previous quarter, from the existing
`year_to_date_amortization` (so editing an asset rewrites past quarters exactly as the app's own 130 does). Date and
period: last day of the quarter. No provider, IVA type and cuotas `0,00` (LSI validation 15 lets `GY8` rows omit the
provider). Invoice type `SF` ("asiento sin obligación de emitir factura"), whose rows AEAT numbers in their own
sequence (LSI validation 37), hence the separate sequence in the spec. Risk: for the IVA book LSI restricts `SF`
to the prorrata adjustment. If AEAT's validator rejects `SF` here, the fallback is `F6` ("justificantes contables",
art. 2.4 RD 1619/2012), which would move these rows into the invoice sequence; the type is one constant and the
sequence rule one function. The linked asset's invoice is an ordinary gasto row with `Bien de inversión = S`, concept
and deductible expense empty, so the price is deducted only through the amortization, as in `compute_modelo_130`.

**4. Receipt number is computed per request.** Invoice rows of the whole year, ordered by date then `created_at`,
numbered 1..n (not only up to the chosen quarter, so an earlier quarter's file and a later one agree on the numbers
they share). Amortization rows have their own sequence. A backdated gasto renumbers later ones; the file is
regenerated, not appended, so that is acceptable. Nothing is stored (storing would invite drift and the roadmap's
"derive, never backfill" habit).

**5. Classification tables, written once.** Incomes: taxable is `S1`; reverse charge `S2` with type and cuota zero
(the only `S2` the app can express is domestic); non-subject is `N2`; exempt is unplaceable (the E1-E6 cause is not
stored). Gastos:

```
operation_type   provider                 clave  ISP  identification
taxable          any country              01     N    by country (decision 6)
exempt/non_subj  any country              01     N    by country; IVA 0, total = base
reverse_charge   EU, not Spain            09     N    type 02
reverse_charge   Spain or non-EU          01     S    by country
```

Total factura is base plus cuota (the full IVA, whatever the deductible share); `Cuota deducible` is the app's
`deductible_iva_amount` and `Gasto deducible` its `deductible_base_amount`. Clave 07, 13 and invoice type `F3` never
occur, so the 130 workbook's filters exclude nothing the app writes.

**6. Identification of the other party is one function.** Spanish country: cleaned NIF in the identification column,
type and country empty. EU other than Spain: type `02`, identification the VAT number as stored (cleaned), country
omitted. Other: type `06` (the generic "otro documento probatorio"; `03` to `05` need facts the app does not hold),
the country code and the id as typed. A missing country is never inferred from the id. This follows LSI's
validation 2 for ingresos and gastos. The sample types Spanish providers `04` with country `ES`; that is ContaSimple's
habit and contradicts LSI, so it is not followed, but it is the first thing to try if AEAT's validator rejects the
empty type. A gasto with no provider tax id (and an income with no client tax id) is unplaceable (`missing_tax_id`); a provider whose "tax id" is a
postal fragment (the sample's `PMB 90375`) is exported as typed, because the app cannot tell.

**7. The review list is typed like Modelo 349's.** An enum of reasons (`missing_country`, `missing_tax_id`,
`invalid_tax_id`, `vat_prefix_mismatch`, `number_too_long`, `tax_id_too_long`, `exempt_cause_unknown`,
`simplified_with_iva`, `simplified_over_limit`, `entity_activity_missing`, `entity_epigrafe_invalid`), an item type
that is an entry (kind, id, number or name, date) or the entity, and one item per entry and reason. `vat_prefix_mismatch`
reuses `vat_matches_country` from `core/eu.py` (a fourth caller; the earlier "revisit at four" note applies and is left
for a separate change). Names longer than 40 characters are truncated, as ContaSimple does, and are not a reason (an assumption,
reversible by turning it into a reason if the user prefers): a name is informational and does not enter any figure; invoice numbers and ids identify the invoice, so they are never
cut. A simplified (`F2`) gasto with deductible IVA is a reason because AEAT forces its deductible cuota to zero while
the app's 303 deducts it (no report reads `invoice_type`); making the app and AEAT agree is a decision for the user
(either reject it on save or let the 303 skip F2), left out of this change and recorded as a risk.

**8. Layout and cell types mirror the sample, behind one table.** Two header rows with AEAT's grouped, merged headers
(texts and column order from LSI rows 7 and 8), data from row 3. Amounts are numeric cells with a two-decimal number
format, dates real date cells formatted `dd/mm/yyyy`, text as text, because that is what the sample (ContaSimple's
output, sold as "listo para presentarlo") holds. Amounts are written from the stored `Decimal`s (quantized to the cent
before the one conversion the library needs, so no float residue such as the sample's `10375.799999999999`). The
header text, widths, merges and cell format per column live in one data table per sheet; a layout surprise from the
validator is a data edit. Alternative: write the amounts as text `66325,12` as LSI's wording suggests; kept as the
fallback because a parser of numeric cells would see the locale-formatted display value anyway.

**9. Concept tables in `core/libro_registro.py`.** `ExpenseCategory` to gasto concept and `IncomeCategory` to income
concept as plain dicts, with frozensets of AEAT's valid concepts copied from LSI. Starting values are section 5 of
the research note; its `JUDGEMENT` rows are the user's to confirm in review. Tests assert that every account of each
enum has a concept and that every concept is in AEAT's list, so adding an account without a concept fails the build
(the way the i18n catalogue test fails on a missing key). A gasto in an amortization account (680-682) uses the same
table (`G38`, `GY8`).

**10. The endpoints and the screen.** `GET /entities/{id}/libro-registro?year&quarter` returns the preview (rows
per kind, the file's computable income and deductible expense, `compute_modelo_130`'s two figures for the same
period, `ready`, the review items). `GET .../libro-registro/file?year&quarter` returns the workbook with
`Content-Disposition: attachment`, or 409 with the same review items. Both depend on `get_owned_entity`. The 130's two
figures are computed by the existing function, independently of the row derivation, so a disagreement is a real
signal. Frontend: a `libro-registro/` folder with a view over a data service (`httpResource` keyed on entity and
period, like `ReportsData`), the shared `PeriodSelector`, and a blob-saving helper beside `open-blob.ts`
(injectable like `OPEN_BLOB` so specs can stand in for the browser). The suggested file name comes from the response's
`Content-Disposition`.

**11. Entity prerequisites are review items, not 422s.** Missing activity code, type or epigrafe, or values of the
wrong length (code 1, type 2, epigrafe at most 4 characters, which the columns allow up to 5 and 10), block the
file and appear in the list so the screen can say where to fix them. Alternative: tighten the entity settings
validation, rejected as out of scope for an export.

## Risks / Trade-offs

- [Header layout, cell types, empty Spanish NIF type, `SF` for amortization: none is verified against AEAT's importer]
  → the generated file is run through AEAT's validation service (task 8.4, by the user) before the change is
  considered done; each point is one constant or table row to adjust, with the fallback recorded in decisions 3, 6
  and 8.
- [Pre130 may add the 5 % gastos de difícil justificación itself, or expect the user to; the books cannot carry
  it] → the preview compares only ingresos computables and gastos deducibles (casillas [01] and [02]) with the app's
  130, not the final result; whether the form's [02] includes the 5 % after an import is UNVERIFIED.
- [Pre303 with an investment-good flag but no bienes sheet] → UNVERIFIED whether the import warns or ignores. The
  asset's IVA regularisation (casillas 30/31) is not modelled anywhere in the app, so nothing is lost relative to
  today.
- [Reverse-charge purchases: the file carries IVA 0, so how Pre303 self-assesses is unverified against the app's 303]
  → the reconciliation covers the 130 only; a 303 comparison is a separate follow-up.
- [The account-to-concept table is judgement] → every judgement row is called out in the research note; the user
  reviews them with the tests green, and a wrong concept changes one table row.
- [A blocked file for a missing provider country on old gastos] → intended: the preview lists them, the user edits
  them, nothing is guessed (the 349 precedent).
- [Renumbering on a backdated gasto] → the file is a fresh export, and Pre130 re-imports a whole file anyway.
- [A new dependency] → XlsxWriter is a single pure-Python package, BSD-licensed, pinned like the others.

## Migration Plan

No migration. Backend first (new routes, new dependency, regenerated OpenAPI), then `npm run gen:api` against the
running backend and the frontend. Rollback is reverting the commit: nothing is stored.

## Open Questions

- The result of the AEAT validator run (decisions 3, 6 and 8) may change constants; if it changes behaviour a spec
  states (for example the amortization numbering), the spec is amended before archive.
