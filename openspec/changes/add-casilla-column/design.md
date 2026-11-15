# Design

## Context

See `proposal.md` for why. The research that decides every number is `ai-docs/casilla-research.md` (AEAT's 130
instructions, the 2026 303 instructions, the Pre303 calculation workbook and the 2025 390 instructions); a casilla
appears in the app only if that file marks it verified for that exact figure.

Current state:
- `Modelo130View` renders a `FIGURES` list (`field`, `total`, `nested`) as a two-column table, label and amount.
- `IvaSummary` is one table for both the 303 and the 390 (base and cuota columns, devengado rows by rate, one soportado
  row, a result row, four non-taxable rows). It matches the fixed 4 / 10 / 21 % rows by value.
- `Modelo303View` already shows `[71]` as a `.casilla.mono` chip in the result card, from a constant `RESULT_BOX`.
- The UI never does arithmetic on money; a figure it needs, the backend returns.

## Goals / Non-Goals

**Goals:**
- A visible, accessible casilla next to each verified figure; one number to copy for the 130's 02 and 03.
- One place that holds the figure-to-casilla mapping per model, so a number that changes in 2027 is a data edit.

**Non-Goals:**
- Tooltips, a casilla for every figure, or any change to a computed value.

## Decisions

**1. A visible casilla, in the figure's own cell, as text.** A `[01]` in the existing monospace `.casilla` style
(already used for `[71]`) sits before the amount, inside the cell for a base or cuota and in a narrow column for the
130. It is plain text, so screen readers read it with the figure, it is selectable and copyable, it works on touch and
needs no hover. Its accessible name is spoken as "casilla 01" through a visually hidden prefix, not through `aria-label`
on a non-interactive element. Alternative: tooltips, as the roadmap first said; rejected because they hide the number
on touch and for keyboard users and the aim is to copy it.

**2. The mapping is a small typed module per model in `reports/`, not text in the templates.** `casillas.ts` exports
`M130_CASILLAS` (backend field to casilla), `M303_CASILLAS` (devengado rate to `{ base, cuota }`, soportado, totals,
`ispIngresos`, `resultado`) and `M390_CASILLAS` (`totalDevengado: 47`, `resultado: 86`). A row with no entry shows
nothing. Each constant carries a comment citing `ai-docs/casilla-research.md`. The 303 constant replaces `RESULT_BOX`.
Alternative: numbers in the HTML; rejected because the 303 and the 390 share a template and must not share numbers.

**3. `IvaSummary` takes the casilla map as an input.** Optional `casillas`: the 303 passes `M303_CASILLAS`, the 390
passes `M390_CASILLAS`, whose rows are mostly empty. A rate row looks its casillas up by value, like the fixed rows
already do (`"21.00"` is the 21 % row), so the other-rate rows 0 % and 5 % get theirs and a 2 % line gets none. The
soportado row shows `28` on its base and `29` and `45` on its cuota; they are equal here because the app computes no
other deduction.

**4. Backend: two new fields on `Modelo130Summary`, `gastos_casilla_02` and `rendimiento_casilla_03`.** Computed in
`_modelo_130_year_to_date` beside the figures they come from: `gastos_deducibles + deduccion` and
`ingresos_computables − gastos_casilla_02`, rounded with `money`, not floored. The names carry the casilla number because
the number is the contract the user copies from; if AEAT renumbers, the fields are renamed with the mapping. Alternative:
descriptive names (`gastos_totales`); rejected because "total gastos" is easy to confuse with `gastos_deducibles`. The
fields are not stored, not nullable, and appear in the OpenAPI schema; `npm run gen:api` regenerates the committed types.
No existing figure changes, so no existing client breaks.

**5. The 130 rows keep their order and the two new rows go after the deduction.** Ingresos, gastos, amortizaciones,
rendimiento neto, deducción, **gastos [02]**, **rendimiento [03]**, base, then as today pago fraccionado [04],
retenciones [06], pagos anteriores [05] and the amount to pay [07]. The base row (floored) keeps its place and shows no
casilla. Alternative: replace `rendimiento_neto` and the base by the two new rows; rejected, it removes the figures the
5 % is visibly computed from. The cost is two near-duplicate rows; the notes explain them.

**5b. Notes are text blocks, like the draft notice.** The 05 / 07 / 19 note sits in the 130's existing `.notice` area;
the reverse-charge note appears in the 303 and the 390 only when `inversion_sujeto_pasivo_gastos` is not `"0.00"`,
compared as a string with `compareMoney`, no arithmetic. The 390's note on 85, 658 and 659 is always shown.

**6. The 390 shows only 47 and 86.** The research found no verified rate or soportado casillas for the 390, so those rows
get none, and the spec forbids a 303 number there (the 390 and 303 number differently).

**7. Casilla rows are covered by the existing i18n rules.** The notes are new keys in both catalogues
(`m130.note.*`, `m303.note.reverseCharge`, `m390.note.*`). The casilla itself is a number, not a string, except for the
word "casilla" in the visually hidden prefix (`report.casilla`, `Casilla {{box}}`). `core/i18n-keys.spec.ts` must keep
passing, so build keys with literal prefixes.

## Risks / Trade-offs

- [A labelled number is wrong for a user's case, for instance casilla 07 when a reduction in 13 applies] → the 130's note
  says so; the label only claims the figure's own casilla; the research file lists what is unverified.
- [The 303 and 390 numbers change for 2027] → the mapping is one module with a cited source; the research file names the
  page, version and hash.
- [The reverse-charge note is missed] → it sits beside the totals it concerns; the real fix, self-assessing that IVA, is out
  of scope and recorded here.
- [Two near-duplicate rows in the 130] → each has a casilla, the others do not, and the notes say what differs.
- [The 130 backend fields are extra API surface] → two additive fields; no migration.

## Migration Plan

No data migration. Backend first (fields and tests), regenerate `schema.ts`, then the views. Rollback is reverting the
change; nothing is stored.

## Open Questions

- The Spanish and English wording of the three notes is settled when the keys are written; it changes no spec.
