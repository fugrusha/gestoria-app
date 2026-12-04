# Proposal

## Why

The app computes Modelo 130 and 303 itself, but the filing still means typing figures into the Sede. AEAT's Pre303,
Pre130 and Renta WEB can instead import the taxpayer's libro registro as one Excel file and fill the forms from it.
The last three changes stored the fields that file needs (gasto invoice details, entity activity codes, ContaSimple
accounts) and `ai-docs/libro-registro-research.md` now records the format from AEAT's own design workbook. What is
missing is the export, and with it a way to see, before filing, whether AEAT's figures from the file would match the
app's.

## What Changes

- **Export of the unified libro (type `T`) for one entity, year to date.** A quarter is chosen; the file holds
  every ingreso and gasto from 1 January to the end of that quarter (Pre130 wants the book cumulative, and Pre303
  takes the same file). Two sheets, `EXPEDIDAS_INGRESOS` and `RECIBIDAS_GASTOS`, in AEAT's column layout, with amounts
  and dates in AEAT's formats, named `<year><NIF>T<name>.xlsx`.
- **Rows derived, not stored.** Every value the sheets need is computed from existing data: the quarter, the NIF type
  and country of the other party, the invoice type, the clave de operación (`01`, or `09` for EU acquisitions), the
  calificación (`S1`, `S2`, `N1`, `N2`) and the reverse-charge and investment-good flags, and the receipt number
  (a correlative sequence per year by date). No new column is added to any ledger.
- **A fixed account-to-concept table** in code (`ExpenseCategory` to `G..`, `IncomeCategory` to `I..`), as the
  ContaSimple-accounts change anticipated. It is a reviewed draft: about a third of the lines have a defensible
  alternative (see design.md).
- **Amortization goes out as gasto rows.** AEAT's Modelo 130 reads asset depreciation from `GY8` rows in the gastos
  sheet, not from the bienes sheet (the 130 calculation workbook lists `GY8`, `G27`-`G33` and `G38` among the
  concepts it sums and reads no bienes sheet). So each asset's amortization for each quarter of the year to date is one
  row with no provider, and the invoice of a linked asset is a row marked `Bien de inversión = S` with no deductible
  amount, which is how the app's own 130 already treats it.
- **Nothing is guessed, nothing is dropped.** A preview lists what cannot be placed (a gasto with no provider
  country, an exempt income with no cause, a name or number over AEAT's length limit, a taxable F2 gasto with
  deductible IVA, an entity with no activity code) and the file is refused (409) until the list is empty. The
  preview also shows the totals AEAT will compute (ingresos computables, gastos deducibles) beside the app's
  Modelo 130, so a mismatch is visible before filing.
- **A "Libro registro" screen** with the period selector, the preview (counts, totals, review list) and the download.

Not changed: the bienes de inversión sheet (it needs a tipo de bien, accumulated figures and IVA regularisation the
app does not hold; the file then has two sheets, which Pre130 accepts), SII, criterio de caja, rectifying
invoices, recargo de equivalencia, rentals, several lines per invoice, the Modelo 100 import, every Modelo
computation, and the 303's treatment of a simplified invoice (see design.md, which lists it as a risk).

## Capabilities

### New Capabilities
- `libro-registro-export`: which rows the unified libro holds for an entity and period, how each field is derived,
  what makes an entry unplaceable and blocks the file, and the preview and download endpoints with their access
  control.
- `web-libro-registro-view`: the screen where a period is chosen, the preview and review list are read, and the file
  is downloaded.

### Modified Capabilities
<!-- None: no existing requirement changes. A gasto's `invoice_type` and an entity's activity fields are read, not
     redefined. -->

## Impact

- Backend: a new `app/core/libro_registro.py` (the code tables and the account mapping), a new
  `app/services/libro_registro.py` (pure derivation into typed rows, the review rules, the quarter's totals) and
  a thin `.xlsx` writer next to it, a new schema module, a new router `endpoints/libro_registro.py` registered in
  the v1 router, one new dependency in `pyproject.toml` for writing the workbook, and tests (a golden file per
  case, a coverage test for the account tables, a reconciliation test against `compute_modelo_130`).
- Frontend: a new `libro-registro/` feature folder (view, data service with a file-saving helper beside
  `open-blob.ts`), a route and a nav entry, regenerated `src/app/api/schema.ts`, both i18n catalogues, and
  English and Spanish specs.
- Docs: AGENTS.md (a paragraph on the export), the roadmap (the "N2 or S2" doubt is closed; the export moves from
  "follows" to done), and `ai-docs/libro-registro-research.md`, whose section 7 is now answerable (see design.md,
  decision 3).
- No migration, no change to any existing endpoint or figure.
- Depends on `add-aeat-ledger-fields`, `use-contasimple-accounts` and `link-asset-to-expense` (all archived).
- Verification outside the test suite: AEAT publishes a validation service for these files, referenced in the format
  document. It is the only authority on several open points (header layout, how Spanish NIFs are typed, the invoice
  type of an amortization row), so the tasks include running a generated file through it, which only the user can do.
