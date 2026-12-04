# Proposal

## Why

The Modelo 130, 303 and 390 views exist so the user can copy figures into AEAT's Sede Electrónica, but only the 303's
result shows which box it goes into (a hard-coded `[71]`, with no source in the specs). Every other figure makes the
user look the casilla up. Reading AEAT's current instructions for this change also showed that the 130 does not map
row by row: the 5 % difícil justificación is *inside* casilla 02, so the form's 02 and 03 are not figures the app
returns today.

## What Changes

- Show a visible casilla number beside each figure whose casilla is verified against AEAT's instructions, in the 130,
  303 and 390 views. A figure with no verified casilla shows none (`ai-docs/casilla-research.md` is the table).
- Modelo 130: the backend returns two new figures, the gastos of casilla 02 (gastos deducibles plus the difícil
  justificación deduction) and the rendimiento of casilla 03 (ingresos minus that, signed), so there is one number
  to copy. The view shows them as two extra rows; no existing figure changes.
- Modelo 130 notes: casilla 07 is shown for the amount to pay with a note that the final amount is casilla 19 and that
  13, 15, 16 and 18 are not computed; casilla 05 carries a note that earlier payments are recomputed, not read from
  what was filed.
- Modelo 303: casillas for the rows that match exactly: devengado at 0 %, 4 %, 5 %, 10 % and 21 % (base and cuota),
  total devengado 27, soportado 28 / 29, total a deducir 45, reverse-charge incomes 122. Exempt, non-subject and
  reverse-charge gastos stay unlabelled. When the backend reports reverse-charge gastos, a note says the app does not
  self-assess their IVA, so 27 and 45 in the Sede will be higher by the same amount.
- Modelo 390: casillas 47 (total cuotas) and 86 (resultado) with a note on 85, 658 and 659. The 390's own rate and
  soportado casillas are not verified and stay unlabelled; the 390 must not show the 303's numbers.
- The 303's hard-coded `[71]` gets a source and moves into the same casilla mapping.
- `AGENTS.md` and the roadmap: record that the 303 base of casilla 28 is the full base (AEAT: "sin prorratear").

Out of scope: tooltips (decided: a visible column), casillas 13, 15, 16, 18 of the 130, the 303's 10/11, 12/13, 30/31,
59, 60, 120, a self-assessed IVA for reverse-charge purchases, the 390's rate rows and by-quarter table, any Modelo 349
change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tax-reports`: Modelo 130 also returns the gastos of casilla 02 and the rendimiento of casilla 03.
- `web-modelo-130-view`: a casilla beside the verified figures, the two new rows, and the 05 / 07 / 19 notes.
- `web-modelo-303-view`: a casilla beside the verified rows and totals, the result's casilla sourced, and the
  reverse-charge note.
- `web-modelo-390-view`: casillas 47 and 86 only, the note on 86, and no 303 numbers.

## Impact

- Backend: `app/schemas/report.py` (`Modelo130Summary` gains two fields), `app/services/reports.py`
  (`_modelo_130_year_to_date`), tests in `tests/` for the 130 (including a loss quarter and the cap), OpenAPI.
- Frontend: regenerated `src/app/api/schema.ts`; the 130, 303 and 390 views and the shared `IvaSummary`
  (which today serves both 303 and 390 and needs a per-model casilla map); a small casilla mapping module in
  `reports/`; styles in the existing `.casilla` pattern; both i18n catalogues (new notes); Spanish and English specs.
- Docs: `ai-docs/casilla-research.md` (new), `AGENTS.md` and `ai-docs/roadmap.md` (the follow-up is done; the 28 base).
- No migration, no new dependency, no change to any existing figure or to Modelo 349 or the libro registro export.
