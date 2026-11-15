# Proposal

## Why

A user who leaves ContaSimple has a year of incomes and gastos there and no way to bring them over except retyping
each one. ContaSimple exports exactly the AEAT libro registro workbook the app already writes
(`EXPEDIDAS_INGRESOS`, `RECIBIDAS_GASTOS`), so the history can be read back. The aim is a one-off migration per user
(the author first, then the friends the app is for) after which Modelo 130 and 303 of the migrated quarters match what
was already filed from ContaSimple.

## What Changes

- The backend reads an uploaded libro registro `.xlsx` and creates the entity's incomes and gastos from its rows.
  One endpoint with a `dry_run` flag: the dry run returns a preview and saves nothing, the real call recomputes the
  same result and saves it. The server keeps nothing between the two calls.
- The result lists **errors** (the file is refused and nothing is saved: all-or-nothing) and **warnings** (the row is
  imported with a stated default). The split is fixed in the design.
- A re-import is expected (a year-to-date file repeats every earlier row). Rows already in the ledger are skipped, not
  overwritten: an income is recognised by its invoice number, a gasto by date, tax id, invoice number and base, counted
  as a multiset so two identical receipts stay two. A matching row that differs from the file is reported, not changed.
- The preview reconciles the **resulting ledger** (existing rows plus the new ones) against the file's totals: the
  Modelo 130 figures and the 303 bases and cuotas per rate, with the rows that explain each difference (for example a
  cuota that differs from the app's by a cent). The app stores base and rate and recomputes the cuota, so no cuota
  override is added; a cent of difference is shown, not hidden.
- An "Importar" screen under the "Exportar" nav group: choose a file, see the preview, confirm. It tells the user to
  import a first migration into a **new** entity, because deleting that entity is the only way back.
- No change to the `Income` or `Expense` models and no migration.

Out of scope: the `BIENES-INVERSION` sheet and treating `GY8` rows as assets (they import as plain gastos at most),
undoing an import (no batch id; deferred), the Modelo 100, creating contacts from the file, importing files other than
ContaSimple's own export (this change is not a general AEAT file reader).

## Capabilities

### New Capabilities

- `libro-registro-import`: reading a libro registro workbook into an entity's incomes and gastos: which rows become
  what, what is an error and what a warning, how rows already present are recognised, and the reconciliation of the
  resulting ledger against the file.
- `web-libro-registro-import-view`: the Importar screen: upload, preview of counts, errors, warnings and the
  file-versus-app totals, and the confirmation that saves.

### Modified Capabilities

None. The export's requirements and the existing ledger screens do not change; the new screen sits beside the export
view.

## Impact

- Backend: a service beside `app/services/libro_registro.py` (parsing the sheets into typed rows and mapping them to
  ledger values, a pure function like the export's), an endpoint under `/entities/{id}/libro-registro/import` behind
  `get_owned_entity`, a bounded upload, and the reverse tables of `app/core/libro_registro.py`. `openpyxl` moves from
  a dev dependency to a runtime one.
- Frontend: a feature view over an `httpResource`-style data service, a file input, i18n keys in both catalogues, a
  nav entry, specs including a Spanish one, and the regenerated `src/app/api/schema.ts`.
- Docs: `ai-docs/libro-registro-research.md` gains the reverse mapping and the sample's findings, and the roadmap moves
  the import out of "Next up" and lists "undo an import" under Deferred.
- Tests: the sample in `ai-docs/excel-examples/` (copied without personal data) and our own export read back as
  fixtures.
