# Design

## Context

See proposal.md for motivation. Current state:

- `GET /entities/{id}/reports/modelo-303` and `.../modelo-390` exist and are covered by tests. Their `Modelo303Summary` and `Modelo390Summary` are already in the generated `schema.ts`. `Modelo390Summary` is a 303-shaped rollup plus `trimestres`, four full 303 summaries.
- Backend devengado and soportado lines are grouped by rate and contain only rates that have entries. Rates are `Numeric(5,2)` decimal strings such as `"21.00"`.
- The frontend never does arithmetic on money. `compareMoney` orders two unsigned decimal strings exactly and returns `undefined` for anything with a sign.
- `Modelo130View` is the template for a report view: an `httpResource` in `ReportsData` keyed on entity and period, a `PeriodSelector`, a note, and loading / error / content states. `PeriodSelector` always shows year and quarter.
- The soportado side of the form is one base and one cuota pair. The backend has only the cuota total.

## Goals / Non-Goals

**Goals:**
- Two read-only views that show the backend's figures in the order of the form, with the same discipline as the Modelo 130 view (no client-side money arithmetic, no zeros while loading or failed).
- One backend field, `total_soportado_base`, so the screen matches the form without summing in the browser.

**Non-Goals:**
- Carrying negative 303 results forward, prorrata, IVA on investment goods, and the rest of Modelo 390's boxes.
- Refactoring `Modelo130View` or its spec.
- Editing, exporting or printing from these views.

## Decisions

### D1. `total_soportado_base` is the sum of full bases of taxable expenses
Added to `Modelo303Summary` and `Modelo390Summary`. In 303 it sums `base_amount` of expenses whose `operation_type` is taxable, without applying `deductible_percentage`. In 390 it is `total("total_soportado_base")`, like the other totals, and each entry of `trimestres` carries its own.

- Why the full base: it matches the base already shown beside the reduced cuota in each per-rate soportado line, so the new total is consistent with the data the API exposes.
- Alternative: base × `deductible_percentage`. Rejected for now because I could not confirm that the form wants a proportional base. **Unverified against AEAT's instructions for the deducible casillas.** If it turns out to be wrong, the change is one expression in `compute_modelo_303` and the matching spec scenario.
- Reverse-charge, exempt and non-subject expenses are excluded; they are reported on their own lines.

### D2. Fixed devengado rows are built in the view from the backend's lines
The shared IVA summary shows 4 %, 10 % and 21 % rows, then one row per remaining backend line. Each fixed row is filled from the backend line whose rate equals it, using `compareMoney(rate, '4') === 0`, so no number conversion happens. If no line matches, the row shows base `0.00` and cuota `0.00`.

- This is the only place the browser supplies a value, and only for a row that has no entries; nothing is summed. The zeros exist only after the report has loaded: while loading or on error the table is not rendered.
- Alternative: backend rows only with an empty-state line. Rejected: the form has fixed rows, and the user copies from the screen into it.
- Soportado has no rate rows, matching the form, so only devengado needs this.

### D3. Sign of the resultado is read from the string
`compareMoney` returns `undefined` for negative strings, so it cannot tell a negative resultado from garbage. A small `isNegative` helper in `core/money.ts` returns true when the string has a leading `-` and at least one non-zero digit (so `"-0.00"` is not negative). The 303 view uses it only to choose a label: to pay when positive, to offset when negative. The value shown is the backend's string.

### D4. One shared IVA summary component for 303 and 390
A component takes the backend's `devengado`, `total_devengado`, `total_soportado_base`, `total_soportado_deducible`, `resultado` and the four non-taxable figures, and renders the table. Modelo 303 uses it directly, and Modelo 390 uses it for the annual figures and adds a per-quarter strip from `trimestres`.

- Both responses share these fields, so the component's input type is the shared subset. This avoids two copies of the fixed-row logic.
- The page chrome (header, period selector, note, loading / error / retry) is **not** extracted: it is a few lines per view, and extracting it would mean also reworking `Modelo130View`. Revisit if a fourth report view appears.

### D5. The period selector can hide its quarter control
`PeriodSelector` gets a `showQuarter` input, defaulting to true so the 130 and 303 are unchanged. The 390 view passes false and keys its resource on the year alone.

- Alternative: a separate year-only selector. Rejected as duplication of the same select and options.

### D6. Data access and routes
`ReportsData` gains `modelo303(entityId, period)` and `modelo390(entityId, year)`, both `httpResource` keyed on the entity so a superseded request is cancelled, exactly like `modelo130`. Types come from `schema.ts` after `npm run gen:api`. Routes are `/modelo-303` and `/modelo-390`, lazy-loaded under `EntityGate`, with two more nav links.

## Risks / Trade-offs

- [The full-base choice in D1 may not match what the form wants for partially deductible expenses] → The spec scenario makes the behavior explicit and it is a one-line change; the draft note already tells the user to check before filing.
- [Fixed rows show `0.00` that the backend did not return] → Limited to rows without entries, never while loading or on error, and stated in the spec.
- [303 still ignores assets, so IVA on investment goods can be missing] → Out of scope here, noted in the proposal; the views inherit the gap and the draft note covers it.
- [Six nav links crowd the toolbar] → Acceptable for now; grouping the report links is a later change if it becomes a problem.
- [Page chrome is duplicated across three views] → Accepted until a fourth view; see D4.
