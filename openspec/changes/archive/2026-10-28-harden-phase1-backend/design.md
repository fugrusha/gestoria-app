# Design

## Context

See proposal.md for motivation. Current state that shapes the approach:

- `Income` and `Expense` store `iva_rate` as a number per row and derive `iva_amount` in Python properties. There is no way to tell a 0% taxable sale from an exempt or non-subject one.
- `app/services/reports.py` loads one quarter of rows and sums them in Python. `compute_modelo_303` sums `iva_amount` without applying `Expense.deductible_percentage`.
- `quantize()` is called without a rounding mode, so it uses banker's rounding (half-even).
- The test suite creates tables with `Base.metadata.create_all` on in-memory SQLite, so it never exercises Alembic. `alembic/versions/` is empty.
- Isolation is enforced only by the `get_owned_entity` dependency. Ledger lookups by id check `entity_id` in each endpoint module; this is the behavior the new isolation tests must pin down.

## Goals / Non-Goals

**Goals:**
- One correct, tested computation path for 130, 303 and 390, with a stable response shape the Angular frontend can build against.
- A single initial Alembic migration that matches the final models, verified against Postgres.
- Tests that fail if any ledger route stops enforcing entity ownership.

**Non-Goals:**
- Storing filed return values. Prior-quarter 130 payments are recomputed.
- Per-entity configuration of the 20% rate or the 5% cap. They are named constants.
- Any frontend, Libro Registro export, or amortization coefficient work.
- Modelo 130 casilla 13 (reduction for prior-year net income of EUR 12,000 or less), casilla 15 (carry-forward of negative results from earlier quarters), and reduced rates for Ceuta/Melilla/La Palma. Output is a draft to check before filing.

## Decisions

**1. Add `operation_type` as a non-native enum column on both `Income` and `Expense`.**
Values: `taxable`, `exempt`, `non_subject`, `reverse_charge`; default `taxable`. Stored like `Expense.category` (`Enum(..., native_enum=False)`), so Postgres and SQLite behave the same and later values need no `ALTER TYPE`.
*Alternatives:* inferring exempt from `iva_rate == 0` (rejected: ambiguous, the exact bug being fixed); a separate IVA-type lookup table (rejected: four fixed values, a table adds joins for nothing).

**2. `iva_amount` becomes 0.00 for exempt and non-subject; reverse charge reports its own base.**
The property stays on the model so existing schema fields (`iva_amount`, `total_amount`) keep working. Reverse-charge entries contribute to a separate base figure in 303 and are not in the rate breakdown.
*Alternative:* force `iva_rate = 0` on write (rejected: loses what the user typed and hides validation problems).

**3. Aggregate in SQL, derive in Python only where rules need it.**
Reports select the rows for the date window and compute per-row amounts through the model properties, so there is one definition of rounding and deductibility. Row counts are small for a single autónomo; SQL `GROUP BY` would duplicate the rounding rules in a second place.
*Alternative:* `SUM`/`GROUP BY` in SQL (rejected for now: faster, but reimplements `quantize` and deductibility; revisit if a ledger grows past tens of thousands of rows).

**4. Share one period-loading helper.**
Both reports use a single helper returning incomes and expenses for a date window. 130 calls it for 1 Jan to quarter end; 303 calls it for one quarter. This removes the duplicated query blocks in `reports.py`.

**5. Modelo 130 computes earlier quarters by recursion over the same function.**
Prior payments for Q are `a_ingresar` of Q-1 down to Q1, each computed from its own YTD window. No stored state, so editing an old entry changes every later quarter consistently.
*Alternative:* a `filed_returns` table storing what was actually submitted (rejected as out of scope; flagged as a likely later need, since real filings can differ from the draft).
*Risk accepted:* if the user filed a figure different from the draft, the app's Q2-Q4 amounts will differ from the real form.
*Checked against AEAT's Modelo 130 instructions (task 1.1):* casilla 05 is the sum of the positive casilla 07 amounts of earlier returns in the same year (negative ones are not counted); casilla 06 is cumulative retenciones from 1 January to quarter end; casilla 07 = casilla 04 - 05 - 06. This matches the spec: amount to pay = 20% of the YTD base - YTD retenciones - earlier payments, floored at 0.00. The floor differs from the form only for a negative casilla 07, which the form carries forward (casilla 15) and this change does not model.

**6. Rounding is `ROUND_HALF_UP` on each derived amount, applied in one place.**
A `money()` helper replaces the scattered `quantize(Decimal("0.01"))` calls in models and reports. This matches how invoices round and keeps per-row cents identical between ledger views and report totals.

**7. 5% deduction and 20% rate are named constants in the reports module.**
`DIFFICULT_TO_JUSTIFY_RATE = 0.05`, `DIFFICULT_TO_JUSTIFY_CAP = 2000.00`, `PAGO_FRACCIONADO_RATE = 0.20`. The deduction is computed on positive YTD net income and the cap is annual, which the cumulative design handles naturally.
*Checked against AEAT (task 1.1):* for the simplified modality the form includes provisiones and gastos de difícil justificación in casilla 02 (gastos), determined under art. 30 of the Reglamento: 5% of positive net income, capped at EUR 2,000 per year. The 20% applies to a positive casilla 03; the form also has 8% for Ceuta/Melilla (and La Palma in Q3-Q4 2026), which does not apply to this user. The 5% is incompatible with the single-client reduction, which this change does not model.

**8. Response shapes.**
- `Modelo130Summary`: adds `deduccion_dificil_justificacion`, `base_pago_fraccionado`, `pagos_trimestres_anteriores`, keeps `period`, `ingresos_computables`, `gastos_deducibles`, `rendimiento_neto`, `retenciones_soportadas`, `pago_fraccionado`, `a_ingresar`. All figures are YTD except `a_ingresar`, which is the amount for this quarter.
- `Modelo303Summary`: `devengado` and `soportado` are lists of `{rate, base, cuota}` for taxable operations only (soportado cuota is the deductible part), plus `total_devengado`, `total_soportado_deducible`, `resultado`, `operaciones_exentas` and `operaciones_no_sujetas` (income side), and `inversion_sujeto_pasivo_ingresos` / `inversion_sujeto_pasivo_gastos` (reverse-charge bases on each side, since both are confirmed).
- `Modelo390Summary`: `year`, per-rate rollup using the same row shape, annual totals of the same fields, and the four embedded quarterly 303 results as `trimestres`.
New route `GET /entities/{id}/reports/modelo-390?year=`.

**9. Single initial migration, generated last.**
Model changes land first, then `alembic revision --autogenerate` produces one migration. It is verified by upgrade, downgrade, and upgrade again against the compose Postgres, plus a check that autogenerate against the migrated database produces no diff. The test suite keeps using `create_all` on SQLite; one extra test applies migrations to SQLite or is left to the manual Postgres check (see tasks).

## Risks / Trade-offs

- **[Risk] The 5% rule may not apply inside Modelo 130 the way assumed (regime and cap).** → Verify against AEAT's current Modelo 130 instructions before coding; if different, only constants and one function change, the response shape does not.
- **[Risk] Operation-type set may not match real operations (for example, reverse charge on expenses vs. incomes).** → The enum is non-native, so adding a value is a code change plus migration of an existing column, not a type change. Reverse-charge reporting is the part most likely to need revisiting.
- **[Risk] Breaking report responses.** → No consumer exists yet; this is the reason the change precedes the frontend.
- **[Trade-off] Recomputed prior payments** may diverge from what was actually filed. → Documented; revisit with a `filed_returns` store if it matters.
- **[Trade-off] Python-side aggregation** is simple and consistent but does not scale to very large ledgers. Acceptable for an invite-only tool.

## Migration Plan

1. Change models and schemas; run tests on SQLite.
2. Generate the single initial migration against an empty Postgres (`docker compose up -d`).
3. Verify upgrade, downgrade, upgrade, and no-diff autogenerate.
4. No data migration: no deployed database exists. Rollback is reverting the commit and dropping the dev database.

## Open Questions

- What exact AEAT boxes (casillas) should the 130 and 303 response fields be labeled with for easier manual entry? This can be added as metadata later without changing computations.
