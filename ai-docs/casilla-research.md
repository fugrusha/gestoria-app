# Casilla research (Modelo 130, 303 and 390 boxes)

Scope: which AEAT casilla (box) each figure of the app's Modelo 130, 303 and 390 views goes into, so the views
can show it beside the figure. Out of scope: Modelo 349 (no casillas, it is a list of operator records), the
libro registro export (it has columns, not casillas), and Modelo 100.

Researched 2026-11-15 from primary sources only. Statements no primary source confirms are marked **UNVERIFIED**
and listed again at the end. A figure whose population is not exactly what a casilla holds stays **unlabelled**.

## Sources used

| Short name | What it is | URL |
| --- | --- | --- |
| AEAT-130 | AEAT "Modelo 130. Instrucciones" page, read in full. Footer "Página actualizada: 11/septiembre/2026". It gives "Casilla NN" headings and rules, not the printed labels. Its payment section still says "Ejercicio 2025" (a stale line on the page). | https://sede.agenciatributaria.gob.es/Sede/impuestos-tasas/impuesto-sobre-renta-personas-fisicas/modelo-130-irpf______esionales-estimacion-directa-fraccionado_/instrucciones.html |
| AEAT-303-1T | AEAT "Modelo 303. Instrucciones 01-1T de 2026", read in full (footer 26/octubre/2026) | https://sede.agenciatributaria.gob.es/Sede/todas-gestiones/impuestos-tasas/iva/modelo-303-iva-autoliquidacion_/instrucciones-2026.html |
| AEAT-303-2T | AEAT "Modelo 303. Instrucciones 02 a 12 y 2T a 4T de 2026", read in full (footer 26/octubre/2026). Casilla numbers and rules match AEAT-303-1T except casilla 112 and the hydrocarbon paragraphs. | https://sede.agenciatributaria.gob.es/Sede/todas-gestiones/impuestos-tasas/iva/modelo-303-iva-autoliquidacion_/instrucciones-2026/instrucciones-02-12-2t-4t-2026.html |
| PRE303-CALC | AEAT "Especificaciones del cálculo de las casillas" of Pre303 (workbook `CALCULO_CASILLAS_IVA_PRE303-LSI.xlsx`, "actualizado 01-01-2026", sha256 `700a42a3…ed4fb`, 46,524 bytes). Three sheets: IVA Devengado, IVA Deducible, Información Adicional. Parsed with openpyxl on 2026-11-15. Page: https://sede.agenciatributaria.gob.es/Sede/iva/pre-303/nuevo-servicio-pre303-importacion-libros-electronico/especificaciones-calculo-casillas.html | https://sede.agenciatributaria.gob.es/static_files/Sede/Tema/IVA/Fact_registro/Libros_registro/CALCULO_CASILLAS_IVA_PRE303-LSI.xlsx |
| AEAT-390 | AEAT "Modelo 390. Instrucciones para cumplimentar el modelo", exercise 2025 (PDF, sha256 `26028dcb…3301d`, 355,432 bytes, text extracted with `pdftotext -layout`). Linked from the 390 procedure page, which has no 2026 instructions yet. | https://sede.agenciatributaria.gob.es/static_files/Sede/Procedimiento_ayuda/G412/Instrucciones_modelo_390-2025.pdf |
| 390-PROC | AEAT Modelo 390 procedure page (updated 13/octubre/2026) | https://sede.agenciatributaria.gob.es/Sede/procedimientoini/G412.shtml |
| TRASLADO-130 | See `ai-docs/libro-registro-research.md`, section 7 (how Pre130 turns the books into casillas 01 to 12). | (there) |

Not read: the printed or online forms themselves (so printed labels are the instructions' wording, not the
form's), AEAT's Manual Práctico chapters, the 2026 390 instructions (not published yet), the Modelo 130 instructions
of earlier years.

---

## 1. Modelo 130

**Answer.** Section I, estimación directa, casillas 01 to 07, then section III (total liquidación) casillas 12 to 19.
The last casilla is 19; there is no later "resultado" box.

| Casilla | Rule (AEAT-130) | App figure |
| --- | --- | --- |
| 01 | "la totalidad de los ingresos íntegros fiscalmente computables", 1 January to the end of the quarter | `ingresos_computables` |
| 02 | deductible gastos plus deductible depreciation and provisions; in the simplified modality it **also includes** "los gastos de difícil justificación" (art. 30 RIRPF) | `gastos_deducibles` **plus** `deduccion_dificil_justificacion` |
| 03 | 02 subtracted from 01; negative with a minus sign | none exactly (see below) |
| 04 | 20 % of the positive amount of 03; 0 if 03 is negative (8 % in Ceuta and Melilla) | `pago_fraccionado` |
| 05 | sum of the positive amounts of casilla 07 of earlier Modelo 130 filings of the year, minus the sum of their casilla 16 | `pagos_trimestres_anteriores` (close, not equal, see below) |
| 06 | retenciones and ingresos a cuenta suffered on the activity's income, 1 January to the end of the quarter | `retenciones_soportadas` |
| 07 | 04 minus 05 and 06, negative with a minus sign | `a_ingresar` before its floor at zero |
| 12 | sum, with signs, of 07 and 11 (11 is section II, agricultural); a negative sum is entered as 0 | not modelled |
| 13 | reduction by the previous year's net activity income: up to 9,000.00 gives 100; 9,000.01 to 10,000.00 gives 75; 10,000.01 to 11,000.00 gives 50; 11,000.01 to 12,000.00 gives 25; above 12,000.00 nothing | not modelled |
| 14 | 12 minus 13, negative with a minus sign | not modelled |
| 15 | earlier quarters' negative 19 not yet deducted, at most the positive 14 | not modelled |
| 16 | 2 % of the housing-loan deduction, at most 660.14 per year, at most 14 minus 15 | not modelled |
| 17 | 14 minus 15 and 16 | not modelled |
| 18 | only for a complementaria: the result to pay of the filing being replaced | not modelled |
| 19 | 17 minus 18; **this is the final amount**; positive goes to clave "I" (ingreso) | none |

Consequences for the app:
- **The 5 % is inside casilla 02.** The app shows `gastos_deducibles`, `rendimiento_neto` (before the 5 %), the
  deduction and `base_pago_fraccionado`. The form's 02 is `gastos_deducibles` + the deduction, and its 03 is
  `ingresos_computables` minus that, which is the app's `base_pago_fraccionado` **only while it is positive**: the app
  floors the base at 0.00, the form's 03 can be negative. Neither 02 nor 03 exists as a single backend figure.
- **05 is not exactly what the app subtracts.** The app subtracts the amounts to pay it *recomputed* for earlier
  quarters, floored at zero each; AEAT's 05 is what was *filed* (positive 07) minus the filed 16. They agree while
  nothing was filed differently and no casilla 16 was used.
- **07 versus a_ingresar.** The app floors the amount to pay at 0.00. The form's 07 can be negative. The amount
  that is finally paid is 19, after 12 to 18, none of which the app computes, so casilla 13 (the low-income
  reduction) is the one most likely to make the filed figure differ from the app's.
- **06 versus the libro registro.** TRASLADO-130 sums only the income concepts `I01`, `I02` and `I07` into 06; the
  app sums every income's withholding (`ai-docs/libro-registro-research.md`, section 7). AEAT-130 itself says
  only "retenciones e ingresos a cuenta soportados".
- **The 5 % itself.** AEAT-130 does not state the percentage or the EUR 2,000 cap (they come from art. 30 RIRPF,
  already in the app); it states only that the amount is part of 02.

**Source(s).** AEAT-130; TRASLADO-130.

---

## 2. Modelo 303 (régimen general)

**Answer.** Verified numbers, from AEAT-303-1T / AEAT-303-2T and PRE303-CALC:

| Casilla | What it holds | Source | App figure |
| --- | --- | --- | --- |
| 01 / 03 | base / cuota at 4 % (02 is the rate) | AEAT-303, PRE303-CALC | devengado row 4 % |
| 04 / 06 | base / cuota at 10 % (05 is the rate) | AEAT-303, PRE303-CALC | devengado row 10 % |
| 07 / 09 | base / cuota at 21 % (08 is the rate) | AEAT-303, PRE303-CALC | devengado row 21 % |
| 150 / 152 | base / cuota at 0 % (151 is the rate) | AEAT-303, PRE303-CALC | devengado row 0 % |
| 154 / 155 | base / cuota at 5 % (153 is the rate) | PRE303-CALC (AEAT-303 lists 153 to 155 only in a heading) | devengado row 5 % |
| 10 / 11 | EU acquisitions of goods and services, base / cuota | AEAT-303, PRE303-CALC | none (see below) |
| 12 / 13 | other reverse-charge purchases, base / cuota | AEAT-303, PRE303-CALC | none |
| 27 | "Total Cuota Devengada" | PRE303-CALC | `total_devengado` |
| 28 / 29 | domestic current purchases, base / cuota; "las bases figurarán sin prorratear" | AEAT-303, PRE303-CALC | `total_soportado_base` / `total_soportado_deducible` |
| 30 / 31 | domestic investment goods, base / cuota | PRE303-CALC | none (the app does not distinguish) |
| 45 | "Total CUOTA a deducir" | PRE303-CALC | `total_soportado_deducible` (total, same value as 29) |
| 46 | "Resultado régimen general" (named inside casilla 64's rule; its own formula is not on the pages) | AEAT-303 | none |
| 71 | "Resultado de la liquidación": 71 = 69 − 70 + 109 | AEAT-303 | `resultado` (already shown) |
| 122 | "Operaciones sujetas con inversión del sujeto pasivo", base, per period (calificación S2) | PRE303-CALC, AEAT-303 | `inversion_sujeto_pasivo_ingresos` |

**Left unlabelled, on purpose (the app's figure is not the casilla's population):**
- `operaciones_exentas`: AEAT splits exempt operations into 59 (EU deliveries, cause E5), 60 (exports, E2 to E4) and
  others; the app does not store the cause (the libro registro export already refuses an exempt income for that reason).
- `operaciones_no_sujetas`: 120 takes only a counterparty **without** an EU VAT number; a non-subject EU B2B service to
  a counterparty with a VAT number lands in no information casilla in PRE303-CALC.
- `inversion_sujeto_pasivo_gastos`: EU acquisitions go to 10/11, other reverse-charge cases to 12/13, and each also
  has a deductible side; the app merges both and carries a base only.

**The reverse-charge gap.** The app computes no self-assessed IVA for a reverse-charge purchase: nothing in
`compute_modelo_303` adds a devengado cuota or a deductible cuota for it. The *resultado* is unaffected because the two
sides would cancel, but 27 and 45 in the Sede would be higher than the app's by the same amount whenever such a
purchase exists. A label on `total_devengado` / `total_soportado_deducible` is true only with that caveat.

**Base of 28 and 30.** AEAT-303 says "En cualquier caso, las bases figurarán sin prorratear" and the sector block
(700) says "se consignará, en todo caso, sin prorratear"; PRE303-CALC takes the row's Base Imponible whole. So the full
base, which is what `total_soportado_base` is, is what 28 wants. This answers the question left open in
`ai-docs/asset-iva-research.md` section 1 for prorrata. For a purchase that is only partly deductible because of
*afectación* (not prorrata) the 303 instructions say nothing; that case stays **UNVERIFIED**.

**Source(s).** AEAT-303-1T, AEAT-303-2T, PRE303-CALC.

---

## 3. Modelo 390

**Answer.** The 390 is still required of an autónomo that files quarterly 303s. AEAT-390 exonerates, among others,
taxpayers in the SII, in the monthly-refund register, large companies, VAT groups, Modelo 369 filers, and quarterly
filers who are only in the simplified regime or only let urban property. A taxpayer who keeps the 303's annual
information casillas (80 to 99) in the last period is a different question: those casillas belong to the 303 and
the pages read do not say they replace the 390 for an autónomo (**UNVERIFIED**).

Verified from AEAT-390 (exercise 2025):

| Casilla | What it holds | App figure |
| --- | --- | --- |
| 33 / 34 | "Total bases y cuotas IVA", all regimes, formulas listed | none |
| 47 | "Total cuotas de IVA y recargo de equivalencia" = 34 plus the recargo cuotas | `total_devengado` (equal when there is no recargo) |
| 86 | "Resultado de la liquidación" = 84 + 659 − 85; 84 = 65 + 83 + 658 | `resultado` (see below) |
| 95 | "Total resultados a ingresar en las autoliquidaciones de IVA del ejercicio": the sum of the amounts to pay of the periodic filings | none |

- `resultado` is the sum of the four quarters' 303 results, negative quarters included. It equals 86 only when there is
  no compensation from the previous year (85), no art. 80.Cinco.5ª regularisation (658), no customs IVA (659) and no
  simplified-regime result (83). The quarters' amounts to pay are 95, which the app does not compute.
- **Not labelled:** the devengado rate rows. AEAT-390 gives the régimen ordinario only as the ranges "01 a 06, 700 a 703
  y 667 a 670" for the rates 0, 4, 10 and 21; the formula of 33 shows 01/02, 03/04, 05/06 as base/cuota pairs, but no
  sentence says which rate each pair is.
- **Not labelled:** soportado. 48 / 49 are domestic current purchases ("importe total de las bases", unprorated) and a
  separate list of boxes (695 to 698, 190, 191, 724, 725, 603 to 606) is by rate; whether 48 / 49 are the total of
  those or a remainder is not stated.
- No casilla "total a deducir" for the régimen general was found in the text, and 65's formula is not given.
- The by-quarter table has no casilla; the nearest is 95.
- The non-taxable figures: AEAT-390's section "Información adicional" numbers (for example 99, 103 to 105, 110, 125)
  were not mapped; same population problem as in the 303.

**Source(s).** AEAT-390, 390-PROC.

---

## 4. Consequences for the change (not a design)

- Label only the rows marked verified above. A row with no verified casilla shows none.
- 130: a backend figure for 02 and one for 03 are needed to give the user one number to copy.
- 303 and 390: the reverse-charge caveat is a visible note when `inversion_sujeto_pasivo_gastos` is not zero.
- 390: label 47 and 86 only; keep its view free of the 303's numbers (the two forms number differently).

## Unverified

- [ ] Printed labels of the 130 and 303 casillas as the forms print them (the instructions give topics).
- [ ] 303 casilla 46's own formula and the exact content of 28 / 29 versus 30 / 31 for an invoice over EUR 3,005.06.
- [ ] 303 casilla 153's role as the 5 % rate cell (only 154 / 155 appear in PRE303-CALC), and that 02, 05, 08, 151
      hold the rate of their row (inferred from the base / cuota numbers; neither source labels them).
- [ ] Whether the 303 base for a gasto that is partly deductible because of afectación is full or proportional.
- [ ] 390: which rate each pair of 01 to 06 holds, whether 48 / 49 are totals, 65's formula, and the 2026 numbering
      (only the 2025 instructions exist).
- [ ] 390: whether an autónomo who completes the 303's annual casillas 80 to 99 still files the 390.
- [ ] Whether TRASLADO-130's restriction of 06 to `I01`, `I02` and `I07` reflects the form or only the import.
- [ ] AEAT-130's payment section says "Ejercicio 2025" while the page is dated September 2026.
