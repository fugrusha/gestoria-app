# Check 5.2: casilla numbers against the Sede's online forms

Working checklist for task 5.2 of `add-casilla-column`. Compare each casilla number shown in the app with the
number the Sede prints beside the same label. Check the value too where it is exact. Mapping:
`frontend/src/app/reports/casillas.ts`; research: `ai-docs/casilla-research.md`.

## Setup: one quarter, four kinds of entry

Use a quarter with all of these. The same entries feed both forms.

| Entry | Why it matters |
| --- | --- |
| Income at 21 % with an IRPF retention | Gives 130 casillas 01 and 06, and 303 casillas 07/09. |
| Income at 4 % or 10 % (optional) | Checks the other devengado pairs. |
| Plain gasto at 21 %, 100 % deductible | Gives 130 casilla 02 and 303 casillas 28/29. |
| Gasto with an amortized asset | Checks that the 130 deducts only the amortization, while the 303 counts the invoice. |
| Reverse-charge gasto | The known gap: 27 and 45 in the Sede will be higher than the app's. |

## Modelo 130 (section I, estimación directa)

- [ ] `ingresos_computables` shows `[01]`. Is it the "ingresos" line?
- [ ] `gastos_casilla_02` shows `[02]`. Gastos including the 5 %, or only the gastos? The research says the 5 % is included.
- [ ] `rendimiento_casilla_03` shows `[03]`. Is it ingresos minus 02, with a minus sign if negative?
- [ ] `pago_fraccionado` shows `[04]`. Is it 20 % of 03?
- [ ] `pagos_trimestres_anteriores` shows `[05]`. Is it the earlier quarters' payments? The app recomputes this; the form wants what was filed.
- [ ] `retenciones_soportadas` shows `[06]`. Is it retenciones soportadas?
- [ ] `a_ingresar` shows `[07]`. Is it 04 minus 05 and 06? The app floors it at 0, the form does not.

Also look for:

- [ ] Whether the form offers 02 and 03 as typed fields or computes them itself.
- [ ] Whether 08 to 11 are agricultural, as expected.
- [ ] Whether the final amount (19) differs from the app's `a_ingresar` because of 13, 15 or 16, which the app does not model.

## Modelo 303 (régimen general)

- [ ] Devengado 4 %: base `[1]`, cuota `[3]`. Is 02 the rate cell?
- [ ] Devengado 10 %: base `[4]`, cuota `[6]`. Is 05 the rate cell?
- [ ] Devengado 21 %: base `[7]`, cuota `[9]`. Is 08 the rate cell?
- [ ] Devengado 0 %: base `[150]`, cuota `[152]`. Is 151 the rate cell?
- [ ] Devengado 5 %: base `[154]`, cuota `[155]`. Is 153 the rate cell? Least certain pair.
- [ ] Total devengado `[27]`. Does it match, apart from the reverse-charge gap?
- [ ] Soportado base `[28]`. Is it the full base ("sin prorratear")?
- [ ] Soportado cuota `[29, 45]`. Does 29 equal 45 in your quarter?
- [ ] ISP incomes base `[122]`. Only if you have an S2 income.
- [ ] Resultado `[71]`. Is it "Resultado de la liquidación"?

Reverse-charge purchase:

- [ ] The Sede shows 27 and 45 higher than the app's by the self-assessed IVA.
- [ ] The resultado still matches.
- [ ] The app's note about the gap appears.

## Modelo 390

The Sede only has the 2025 instructions, so there is no 2026 form to compare against.

- [ ] `[47]` (total devengado) against the 2025 form or its instructions.
- [ ] `[86]` (resultado) against the 2025 form or its instructions.
- [ ] The soportado and by-rate boxes are not labelled in the view (expected).

## Outcomes

- Every number matches: tick 5.2; the change can be archived.
- A number is wrong: fix `casillas.ts` and `ai-docs/casilla-research.md` before archiving. The mapping is a data edit.
- A printed label differs from the instructions' wording: this closes the first "Unverified" item in the research doc.
