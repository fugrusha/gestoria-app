# Libro Registro export research (AEAT "Importar libros" format, IRPF + IVA unified book)

Scope: the Excel file AEAT's Pre303, Pre130 and Renta WEB import services read, filled from the app's ingresos
and gastos for an autónomo in IVA régimen general and estimación directa simplificada. Out of scope for the first
export: the bienes de inversión sheet (section 7), SII, criterio de caja, rectificativas, recargo de equivalencia,
REAGYP, IGIC/IPSI, rentals.

Researched 2026-11-15; sections 7 and 9 were updated the same day after reading AEAT's "Traslado Libros a Casillas
130" workbook. The code lists and validation rules in sections 2 to 4 are read from AEAT's own design
workbook, a copy of which is in `ai-docs/aeat-design/LSI.xlsx` (sha256 `d35e92f2…b497d`, 58,337 bytes), so they are
**VERIFIED** against the primary text. Mappings that are our judgement, and facts read only from the one sample
file, are marked **JUDGEMENT** or **SAMPLE ONLY**. Everything unconfirmed is listed again in section 9.

## Sources used

| Short name | What it is | URL |
| --- | --- | --- |
| LSI | AEAT workbook "Diseños de registro normalizados para los Libros Registro del IVA y del IRPF presentados en formato XLXS (actualizado 01-01-2026)". Three sheets, with the columns, types, lengths and numbered validations. Copied to `ai-docs/aeat-design/LSI.xlsx`. | https://sede.agenciatributaria.gob.es/static_files/AEAT/LSI.xlsx |
| LSI-PAGE | The sede page that offers LSI and LSIJ (the latter is for personas jurídicas, not read). "Página actualizada: 13/octubre/2026". | https://sede.agenciatributaria.gob.es/Sede/iva/pre-303/nuevo-servicio-pre303-importacion-libros-electronico/disenos-registro-normalizados-libros-registro.html |
| FORMATO | AEAT "Formatos de los Libros Registro de IVA e IRPF", v. 18.02.2026, 13 pages (file naming, sheet names, import requirements per service, templates). Text extracted locally. | https://www3.agenciatributaria.gob.es/static_files/Sede/Tema/IVA/Fact_registro/Libros_registro/Formato_Electronico_Comun_Libros_Registro_IVA_IRPF.pdf |
| PRE130 | AEAT sede, Pre130 "Colectivo importación de libros" (updated 01/abril/2026). | https://sede.agenciatributaria.gob.es/Sede/ayuda/consultas-informaticas/presentacion-declaraciones-ayuda-tecnica/modelo-130/pre130-colectivo-importacion.html |
| CS-EXPORT | ContaSimple academy, "Exportar libros de registro". Secondary source, used only for what ContaSimple's own export looks like. | https://www.contasimple.com/academia/como-exportar-libros-de-registro/ |
| SAMPLE | `ai-docs/excel-examples/2026Z3258831NTHolovkoAndrii copy.xlsx`: the author's own file for 2026 (9 ingresos, 47 gastos, no bienes). Last saved by the author in Excel on 2026-11-13. Evidence of columns and of what ContaSimple and the author produce, **not** of what AEAT accepts. | local |
| TRASLADO-130 | AEAT workbook "Traslado Libros a Casillas 130": how Pre130 turns the books into casillas [01] to [12]. Copied to `ai-docs/aeat-design/Traslado_Libros_a_Casillas_130.xlsx` (sha256 `19389f89…c7d7b`, 97,313 bytes). Read on 2026-11-15. | https://sede.agenciatributaria.gob.es/static_files/Sede/Tema/IVA/Fact_registro/Libros_registro/Traslado_Libros_a_Casillas_130.xlsx |
| INV-RESEARCH | `ai-docs/invoice-legal-research.md`, which already records AEAT's FAQ on booking EU services as N2. | local |

Not read: the validation servlet, the LSIJ workbook, the AEAT blank templates
(`PLANTILLA_LIBROS v9.0_PJ.xlsx`, `PLANTILLA_LIBROS_UNIFICADOS v9.0.xlsx`) and the Orden HAC/773/2019 itself.

---

## 1. The file

**VERIFIED (FORMATO, PRE130).**

- Only `.xlsx`, at most 4 MB.
- The name is the concatenation of ejercicio, NIF, book type and a free name. Type **T** means "all books
  unified for IRPF and IVA in one file": sheets `EXPEDIDAS_INGRESOS`, `RECIBIDAS_GASTOS` and, if any,
  `BIENES-INVERSIÓN`. The sample is `2026` + `Z3258831N` + `T` + name, so it is a type T file. Other types: C
  (IVA only), D (IRPF only, sheets `INGRESOS`, `GASTOS`).
- For Pre130 and Pre303 the same unified file serves both: an import for the 1T of one fills the 1T of the other
  ("a elección del contribuyente"), and a previously imported book is reused when the year and the joint
  keeping of the books match.
- Each book covers all the taxpayer's activities in one sheet.
- Pre130 wants the book cumulative: "el período comprendido entre el primer día del año y el último día del
  trimestre", "SIN fraccionar por trimestre". Rows carry their own ejercicio and periodo.
- The import fills "Ingresos Computables" and "Gastos Fiscalmente Deducibles" of the 130 (PRE130).
- The same books also feed Renta WEB (Modelo 100). A table "Traslado Libros a Casillas RW" exists (not read).
- AEAT offers a **validation service for these files** ("Servicio de validación de ficheros de LLR", a servlet
  for tests, for Renta WEB, Pre303 and Pre130). Its URL is a hyperlink in FORMATO and was not resolved here. It
  means a generated file can be checked without filing anything.

**Header layout.** LSI has the title block in rows 1 to 5, the two-row header in rows 7 and 8, the type row in
row 9 and the validations below, so it is a design document, not an importable file. The SAMPLE has the
two-row header in rows 1 and 2 with merged header cells and data from row 3. Which of the AEAT templates' layout
the importer accepts is **UNVERIFIED**. A claim seen in a search summary that the file may hold no formulas and
no merged cells is **not** in FORMATO and is not relied on.

**Value formats (validation 3 and 5 of the design).** Numbers are Decimal(length, 2): no thousands separator,
comma as decimal separator, always two decimals, a leading `-` for negatives, no currency, accounting or
percentage format. `66325,12` is right, `66.325,12`, `66325.12` and `135` are wrong. IVA types and recargo of 0 %
are written `0,00`. Dates are `dd/mm/yyyy`. Whether a numeric cell with a number format meets this, or only a
text cell does, is **UNVERIFIED**; the SAMPLE stores plain numbers and date serials, including float noise such
as `10375.799999999999`.

---

## 2. Sheet EXPEDIDAS_INGRESOS (columns A to AJ)

**VERIFIED (LSI).** Column, then type and maximum length, then what we would put.

| Col | Field | Type | Source in the app |
| --- | --- | --- | --- |
| A, B | Autoliquidación ejercicio, periodo | Dec(4,0), text(2) | Year and `1T`..`4T` of the operation date, in default of it the issue date (validation 11). Where IVA and IRPF periods differ, IVA's is used. |
| C, D, E | Actividad código, tipo, grupo/epígrafe IAE | text 1, 2, 4 | `activity_code`, `activity_type`, `iae_epigrafe` of the entity (SAMPLE: `A`, `05`, `763`). |
| F | Tipo de factura | text(2) | `F1` for an income (an F2 would need no client; none is modelled). |
| G | Concepto de ingreso | text(3) | From the account, section 5. |
| H | Ingreso computable | Dec(12,2) | The base. Empty if the income is not computable. |
| I | Fecha expedición | date | `issue_date`. |
| J | Fecha operación | date | Empty unless it differs from the issue date (validation 1); the app has one date. |
| K, L, M | Serie, número, número final | text 20 | `invoice_number` goes in Número, 20 characters at most (the app allows 50). The SAMPLE puts `Facturas normales` in Serie (ContaSimple's series name); whether Serie may stay empty is **UNVERIFIED**. |
| N, O, P | NIF destinatario: tipo, país, identificación | 2, 2, 20 | See section 4. |
| Q | Nombre destinatario | text 40 | `client_name`, truncated to 40 by ContaSimple (SAMPLE). |
| R | Clave de operación | text(2) | `01` general. |
| S | Calificación | text(2) | S1, S2, N1, N2, see below. |
| T | Operación exenta | text(2) | E1 to E6, see below. |
| U..Z | Total factura, base, tipo IVA, cuota, tipo recargo, cuota recargo | Dec | From the income. |
| AA..AD | Cobro (criterio de caja) | | Empty. |
| AE, AF | Tipo y importe retenido del IRPF | Dec(4,2), Dec(12,2) | `irpf_withholding_rate` and amount, written once per invoice. |
| AG..AJ | Acuerdo de facturación, inmueble, referencia externa | | Empty. |

**Codes (all VERIFIED).**

- Tipo de factura: F1 (identified recipient), F2 (no recipient), F3, F4, R1 to R5, SF, DV, AJ.
- Concepto de ingreso: I01 operating income; I02 financial income from deferring or splitting payments;
  I03 current subsidies; I04 capital subsidies imputed; I05 IVA devengado (recargos); I06 change in stock;
  I07 other income; I08 self-consumption; I09 transfer of assets that had free depreciation.
- Clave de operación (expedidas): 01 general; 02 exportación; 03 bienes usados; 04 oro de inversión; 05 agencias
  de viajes; 06 grupo de entidades; 07 criterio de caja; 08 IPSI/IGIC; 09 agencias de viaje como mediadoras;
  10 cobros por cuenta de terceros; 11 to 13 arrendamientos de local; 14, 15 IVA pendiente de devengo;
  17 OSS/IOSS; 18 recargo de equivalencia; 19 REAGYP.
- Calificación: **S1** sujeta y no exenta sin inversión del sujeto pasivo; **S2** con inversión; **N1** no
  sujeta art. 7, 14, otros; **N2** no sujeta por reglas de localización.
- Operación exenta: E1 art. 20; E2 art. 21; E3 art. 22; E4 arts. 23 y 24; E5 art. 25; E6 otros.
- Actividad código: A (IAE), B (no IAE), C (no iniciada), D (arrendadores). Tipo for A: 01 arrendadores, 02
  ganadería independiente, 03 resto empresariales, 04 profesionales artísticos o deportivos, 05 resto de
  profesionales.

**Rules that bind us (validation numbers from LSI).**

- **S1 (21):** IVA type required, cuota = base × type, same sign.
- **S2 (22):** IVA type 0 and cuota 0; only with clave 01, 04, 05 or 12 and type F1, F3 or R1 to R4.
- **N2 and exempt (37):** if IVA type and cuota are filled they are zero, and Total = Base.
- **EU recipient (29):** NIF type `02` requires an id that fits that country's VAT structure and type F1, F3, R1 to R4.
- **F1 (33):** the recipient's NIF is mandatory.
- **IRPF-only fields (12):** if the books are kept apart, the IVA book leaves the IRPF columns empty and the
  reverse. Not relevant to a unified book.
- **Row per concept (7):** an invoice with several concepts or IVA types takes one row per concept or type, and
  withholding is written once.
- **Dates (25):** issue date not before the operation date, except claves 14 and 15.

**Applied to EU B2B services.** An income that is `non_subject`, with a client in an EU state other than Spain,
is `N2`, tipo NIF `02`, país implicit, clave `01`, IVA type and cuota `0,00` or empty, Total = Base. This matches
INV-RESEARCH (AEAT's FAQ on booking) and the SAMPLE (all 9 rows: F1, I01, N2, `02`, `EE`, clave 01). The earlier
roadmap doubt "N2 or S2" is therefore answered by the design itself: S2 is domestic reverse charge.

**Exempt.** The app stores `exempt` with no cause. The export cannot choose among E1 to E6 and an income in that
state goes on the "review" list, unless a cause is added to the model. **JUDGEMENT:** a single-activity software
autónomo is unlikely to need it.

---

## 3. Sheet RECIBIDAS_GASTOS (columns A to AP)

**VERIFIED (LSI).**

| Col | Field | Type | Source in the app |
| --- | --- | --- | --- |
| A, B | Autoliquidación ejercicio, periodo | | Quarter in which the invoice is booked (validation 12): not before the issue date's. In the app, `expense_date`. |
| C, D, E | Actividad | | As for ingresos. |
| F | Tipo de factura | text(2) | `invoice_type` (F1, F2). |
| G | Concepto de gasto | text(3) | From the account, section 5. Empty if the gasto is not deductible for IRPF (validation 13). |
| H | Gasto deducible | Dec(12,2) | `deductible_base_amount`. At most the base (G25 and a few keys excepted). |
| I, J | Fecha expedición, fecha operación | date | `expense_date`; operation date empty. |
| K, L | Serie-número, número final | text 40, 20 | `invoice_number` (40 at most). |
| M | **Fecha recepción** | date | Mandatory (validation 19), on or after the issue date. The app has one date. |
| N, O | **Número recepción**, final | text 20 | A correlative number for all documents of the year (validation 37), see below. |
| P, Q, R | NIF expedidor: tipo, país, identificación | 2, 2, 20 | Section 4. |
| S | Nombre expedidor | text 40 | `provider_name`, 40 at most. |
| T | Clave de operación | text(2) | 01, or 09 for EU acquisitions. |
| U | Bien de inversión | S/N | `S` when an asset points at the gasto (`Asset.expense_id`). Must be N for claves 02 and 08. |
| V | Inversión del sujeto pasivo | S/N | `S` for `reverse_charge`; must be N for claves 07, 08, 09. |
| W, X, Y | Deducible en periodo posterior, ejercicio, periodo | | `N`, empty. |
| Z..AF | Total, base, tipo IVA, cuota soportada, cuota deducible, recargo | Dec | `deductible_iva_amount` for cuota deducible. |
| AG..AJ | Pago (criterio de caja) | | Empty. |
| AK, AL | Retención IRPF | | The app does not model withholding on gastos. |
| AM..AP | Acuerdo, inmueble, referencia | | Empty. |

**Codes (VERIFIED).**

- Tipo de factura adds F5 (importaciones DUA), F6 (justificantes contables), LC (liquidación complementaria
  aduanas) to the F1 to F4, R1 to R5, SF of ingresos.
- Clave de operación (recibidas): 01 general; 02 compensación REAGYP; 03 bienes usados; 04 oro; 05 agencias de
  viajes; 06 grupo de entidades; 07 criterio de caja; 08 IPSI/IGIC; **09 adquisiciones intracomunitarias de
  bienes y prestaciones de servicios**; 12 arrendamiento de local; 13 importación sin DUA; 18 recargo de
  equivalencia; 19 REAGYP.
- Concepto de gasto: G01 compra de existencias; G02 variación de existencias; G03 otros consumos de explotación;
  G04 sueldos y salarios; G05 Seguridad Social a cargo de la empresa; G06 SS y mutualidades del titular (admitted
  only up to 1T 2024); **G45 SS del titular**; **G46 mutualidades alternativas del titular**; G07 indemnizaciones;
  G08 dietas del personal; G09 previsión social del personal; G10 otros gastos de personal; G11 manutención del
  contribuyente; G12 arrendamientos y cánones; G13 reparaciones y conservación; **GY4 suministros** (or G14
  electricidad, G15 agua, G16 gas, G17 telefonía e internet); G18 otros suministros; **G19 servicios de
  profesionales independientes** (or G40 formalización de contratos, G41 defensa jurídica, G42 otras cantidades
  devengadas por terceros por servicios personales); G20 primas de seguros; **G22 otros servicios exteriores** (or
  G44 gastos de comunidad); G23 intereses de deudas; G24 otros gastos financieros; G25 IVA soportado (recargos);
  G26 otros tributos; **GY8 amortización del inmovilizado material** (or G27 edificios, G28 instalaciones y
  mobiliario, G29 maquinaria, G30 transporte, G31 equipos electrónicos e informáticos, G32 útiles y herramientas,
  G33 ganado y cultivos); G38 amortización del inmovilizado inmaterial; G34 insolvencias; G35, G36 mecenazgo;
  G43 dudoso cobro; G37 otros conceptos fiscalmente deducibles; G39 provisiones; G47, G48 regularización RETA.

**Rules that bind us.**

- **EU acquisitions, clave 09 (26):** Inversión del sujeto pasivo must be `N`, type F1 (or R1 to R4), and the
  identification must fit the NIF-IVA structure of the country. Total = Base (32).
- **Non-EU or other reverse charge, ISP = S:** Total = Base (32). No rule forbids IVA type and cuota of zero.
- **Cuota deducible (33):** for F2 it must be **0**; for G25 it must be 0; for claves 13, 18, 19 it must be 0;
  it cannot exceed the cuota soportada; and when the IVA type is not zero, cuota = type × base.
- **Número recepción (37):** all invoices, accounting vouchers and customs documents are numbered correlatively;
  only type `SF` has its own independent sequence.
- **Simplified invoices (27):** F2 with a total above EUR 3,000 is rejected.
- **No invoice (15):** concepts G02, GY8, G38 and G39 need no provider and take IVA type and cuotas of 0,00.
- **Deducible (13):** "Si el gasto no es deducible no se consignará concepto de gasto."

**Applied to services bought from abroad.** EU provider with a VAT number: clave `09`, ISP `N`, NIF type `02`,
Total = Base, IVA 0. Provider outside the EU: clave `01`, ISP `S`, NIF type from `03` to `06`, Total = Base. The
SAMPLE follows exactly this (LinkedIn Ireland: `09`, `N`, `02`, `IE`; Anthropic and OpenAI, US: `01`, `S`, `06`).
So the sample's two patterns are consistent with the design; the earlier worry that they contradict was wrong.

**Whether the AEAT's 303 and the app's 303 agree for ISP.** In the SAMPLE the ISP rows have IVA type 0 and cuota
0, so the file itself carries no self-assessed IVA. How Pre303 turns those rows into casillas (and whether it
self-assesses) is **UNVERIFIED**, as is how the app's 303 does it.

---

## 4. Identifying the other party

**VERIFIED (LSI validation 2 of ingresos, validation 2 of gastos).**

- A Spanish counterparty: a NIF of 9 characters, one letter at the start or end and 8 digits, written with no
  hyphen, slash, dot or space (`A-12345678` is wrong).
- A foreign counterparty: the tipo in the country of residence, the ISO 3166-1 alpha-2 country, and the id with at
  most 20 alphanumeric characters:
  `02` NIF-IVA intracomunitario; `03` pasaporte; `04` documento oficial de identificación del país de residencia;
  `05` certificado de residencia; `06` otro documento probatorio.
  The country is not mandatory when the tipo is `02`.
- A simplified invoice without an identified recipient: empty NIF and the name `VENTAS A CONSUMIDOR FINAL`.

**SAMPLE ONLY, and at odds with the above.** The sample types the Spanish providers `04` with country `ES`
(for example `B72684988`, `Q4669007I`), and writes Apple Distribution International, an Irish company with a
Spanish NIF, as tipo `04`, `ES`, `ESN0072469J` (11 characters, which would fail the 9-character rule if it were
treated as a Spanish NIF). The US providers have as "identification" `PMB 90375` (an address fragment) and
`EU372041333` (an EU OSS number). Treat all of this as ContaSimple's or the author's workaround, not as the rule.
For a provider with no real tax id, what AEAT accepts in the identification column is **UNVERIFIED**.

**What the app can derive.** From `provider_country` and `provider_tax_id` (and `client_*` for incomes):

```
country = ES                          -> no tipo, NIF in Identificación (9 chars, cleaned)
country in EU, other than ES, with
  VAT prefix on the id                -> tipo 02, id as given (<= 20)
other country                         -> tipo 03..06 (default 06), country code, id as given
country missing                       -> cannot be placed: review list
```

---

## 5. Account to concept code (the table the export owns)

The code lists above are AEAT's; the **mapping from ContaSimple's accounts to them is not an AEAT rule**, so
each line is **JUDGEMENT** unless noted. The Spanish account names are those in
`frontend/src/app/core/i18n-es.ts`.

| Account | Name (shortened) | Concepto | Note |
| --- | --- | --- | --- |
| 600 | Compras de mercaderías | G01 | |
| 602 | Otros aprovisionamientos | G03 | |
| 607 | Trabajos de otras empresas | G22 | |
| 621 | Arrendamientos y cánones | G12 | |
| 622 | Reparaciones y conservación | G13 | |
| 623 | Profesionales independientes | G19 | |
| 6231 | Profesionales sin alta en act. económica | G42 | alternative G19 |
| 624 | Transportes | G22 | |
| 625 | Primas de seguros | G20 | |
| 626 | Servicios bancarios | G22 | alternative G24 |
| 627 | Publicidad, propaganda y RRPP | G22 | |
| 628 | Suministros | GY4 | or G14 to G17 |
| 629 | Otros servicios | G22 | |
| 6291 | Comunicaciones | G17 | or GY4 |
| 6292 | Viajes y desplazamientos | G22 | |
| 6293 | Material de oficina | G03 | alternative G22 |
| 6294 | Material informático | G03 | alternative G37 |
| 6295 | Manutención del autónomo | G11 | |
| 6297 | Afiliaciones y suscripciones | G22 | |
| 631 | Otros tributos | G26 | |
| 640 | Sueldos y salarios | G04 | |
| 641 | Indemnizaciones | G07 | |
| 642 | SS a cargo de la empresa | G05 | |
| 6421 | SS de los empleados | G05 | |
| 6422 | SS del titular y mutualidades | **G45** | G46 if it is a mutualidad |
| 649 | Otros gastos sociales | G10 | |
| 660 | Gastos financieros | G24 | |
| 662, 663 | Intereses de deudas | G23 | |
| 680 | Amortización inmovilizado intangible | G38 | see section 7 |
| 681, 682 | Amortización material, inversiones inmobiliarias | GY8 | see section 7 |
| 700, 705, 7098, 7099, 752 | Ventas, prestación de servicios, arrendamiento | I01 | |
| 740, 746 | Subvenciones a la explotación, al capital | I03, I04 | |
| 747, 769 | Otras subvenciones, ingresos financieros | I07, I02 | |

About a third of these have a defensible alternative. The SAMPLE shows the same ambiguity: software
subscriptions (Anthropic, OpenAI, Apple) are `G37`, LinkedIn is `G22`, a consulting firm and a design firm are
`G19` and `G22`. The mapping is a reviewed table in code (`app/core/libro_registro.py`) with a test that every account has a
concept and every concept is in AEAT's list, so a new account cannot be added without a code.

**Sample finding.** The 88.56 EUR monthly payments to "TGSS En Valencia" are booked `G05` in the sample, although
the SS of the **titular** is `G45` since 2T 2024 (G06 was admitted only until 1T 2024) and G05 is the employer's
share for employees. They are very likely the owner's own contributions. Whether the importer rejects the row is
**UNVERIFIED**; the account that would produce G45 here is 6422.

ContaSimple's help page (CS-EXPORT) lists codes the author must fill in, among them `GX1` to `GX8`, which are not
in the 2026 design. It may be describing an older design; LSI is the reference.

---

## 6. What the app would still lack

| Need | State today | Consequence |
| --- | --- | --- |
| Número recepción | not stored | Derive: the year's gastos ordered by `expense_date` then `created_at`, numbered 1..n, stable for a given dataset. A backdated gasto renumbers the rest; acceptable for a generated file. |
| Provider country on older gastos | `null` (never backfilled) | Review list, as in the Modelo 349. |
| Exempt cause (E1 to E6) | not stored | Review list for `exempt` incomes (section 2). |
| NIF tipo | derivable (section 4) | No new column. |
| Fecha recepción vs expedición | one date | Both from `expense_date`, as the SAMPLE does. |
| Length limits | 255, 50 | Names over 40 and numbers over 20 or 40 go to the review list instead of being truncated silently. |
| F2 with deductible IVA | allowed | The AEAT demands cuota deducible 0 for F2, but the app's 303 deducts it (no report reads `invoice_type`). The export lists such a gasto for review and does not alter it; whether to validate on save or let the 303 skip F2 is still **the user's decision**. |
| Gasto not deductible in IRPF | `deductible_percentage` 0 | Row with no concepto and empty Gasto deducible. |
| Withholding on gastos | not modelled | Columns left empty. |

---

## 7. Depreciation and the bienes sheet

**VERIFIED (LSI, bienes sheet).**

- The sheet needs, per asset: `Tipo de bien` (11 to 49: 12 edificaciones, 21 maquinaria, 22 elementos de
  transporte, 23 ordenadores y equipos informáticos, 24 mobiliario, 25 instalaciones, 28 útiles y herramientas,
  29 otro material, 31 patentes y marcas, 33 aplicaciones informáticas, and others), identifier and literal,
  start of use, acquisition value, depreciable value, method, percentage, accumulated amortization at the start
  and at the end of the year, the year's amount and the pending amount, the invoice reference, the provider's
  id, and the IVA regularisation columns.
- `Periodo` there is `4T` or `0A`, annual.
- The app has none of: tipo de bien (the field would be new), percentage, accumulated figures. It has a manual
  annual amount and a method.

**VERIFIED (TRASLADO-130), answering the question this section used to leave open.** Pre130 reads asset
amortization from the **gastos sheet**, not from the bienes sheet. Casilla [01] sums "Ingreso computable" of the
income sheet and casilla [02] "Gasto computable" of the expense sheet over the concepts `G01` to `G48` (without
`G21`, which does not exist), `GY4` and `GY8`, which includes every amortization concept (`GY8`, `G27` to `G33`,
`G38`). The workbook has no bienes sheet among its sources. It excludes invoice type `F3` and claves outside
`01 02 03 05 08 09 12 18 19`, is cumulative from 1 January to the end of the quarter, and places a row in the
quarter of its operation date or, with none, its issue date (its reception date for the expense sheet).
So an app that exports `GY8` rows in RECIBIDAS_GASTOS reconciles with its own Modelo 130, and the first export
has no bienes sheet (the file then has two sheets). The app's export does exactly that: one `GY8` row per asset
per quarter whose year-to-date amortization changed, invoice type `SF`, and the invoice of a linked asset marked
`Bien de inversión = S` with no concept and no deductible expense. The export's totals are reconciled with the
app's 130 in `tests/test_libro_registro_api.py`.

Two further facts from the same workbook, not used by the export: the retentions of casilla [06] sum only the
income concepts `I01`, `I02` and `I07` (the app's 130 sums every income's withholding, so a withheld income in
account 740 or 746 would differ), and the 5 % gastos de difícil justificación is not part of [01] to [02]
(whether Pre130 adds it itself is still unverified).

---

## 8. Consequences for the change (not a design)

- The generator can be a pure function (rows as typed values) with a thin `.xlsx` writer, as `reports.py` and
  `amortization.py` are, plus a "review" list of what cannot be placed, like the 349.
- A year-to-date file per entity and year (cumulative to the chosen quarter) matches what Pre130 expects and,
  by the same file, Pre303.
- Money must be written from Decimals, in the format of section 1.
- Whether to fill a bundled AEAT template or build the sheets from scratch depends on what the importer accepts
  (section 1, header layout), which the validation service can decide.

---

## 9. Unverified, listed again

1. Whether the importer needs the template's exact header layout, and whether merged header cells, formulas or
   cell number formats are accepted (FORMATO does not say; the sample has merged headers).
2. Whether Serie may be empty, and what a provider with no tax id puts in Identificación.
3. ~~Where the AEAT reads asset amortization for the 130~~: answered, from `GY8` rows of the gastos sheet
   (section 7). What stays unverified is whether the importer accepts invoice type `SF` on those rows (the
   fallback is `F6`).
4. How Pre303 treats reverse-charge rows with IVA type 0, against the app's 303.
5. The "Casillas RW" workbook, the validation servlet's URL, the LSIJ workbook and the AEAT blank templates
   were not read.
6. Every row of the mapping in section 5 marked JUDGEMENT, including the G45 reading of the sample's TGSS rows.
7. Whether a single yearly file really serves all four quarters of both imports (PRE130 says the import is
   cumulative from 1 January; the combined behaviour was not tested).
8. Everything read from the SAMPLE only: the author's file has been through Excel and is not proof of
   acceptance. In particular, duplicate Número recepción (43 twice), float noise in amounts and the `04`/`ES`
   typing of Spanish providers contradict the design.


---

## 10. Reading the file back (the import)

What `add-libro-registro-import` learned from the one real file, ContaSimple's export (9 incomes, 47 gastos, an empty
bienes sheet; the anonymised copy is `backend/tests/fixtures/libro_sample.xlsx`).

- **Cents.** 7 of the 47 gastos carry a cuota of 29.50 where base 140.50 times 21 % rounds to 29.51 (ContaSimple derived
  the base from a total of 170.00). The app stores base and rate and recomputes the cuota, so these import with a
  `cuota_differs` warning and the 303 differs by one cent each; the reconciliation lists them. The author confirmed
  the invoices themselves state 170.00 with IVA 29.50, so the file is right and the one-cent difference is the app's
  rounding, accepted (a cuota override stays deferred).
- **Deductible amounts that are not the base.** 4 gastos (the US reverse-charge subscriptions) have a Gasto deducible
  of 17.47 against a base of 17.48, and three above the base (18.20 against 17.48, and two like it). The app keeps one
  percentage for base and cuota, so the ratio is rounded and capped at 100 (`deductible_rounded`) and the 130 differs by
  the amounts, listed against the figure. The author confirmed these amounts were edited by hand in
  ContaSimple (rows 38, 39, 43 and 44), so the 2.15 difference in the 130 of 3T is accepted.
- **The serie of an income is a literal** (`Facturas normales`); the number is `Número` alone and the serie is ignored.
- **Duplicate Número recepción** (43 twice, the two TGSS gastos of 3T) and two gastos with no invoice number: the receipt
  number is read for nothing, and a gasto may have no number.
- **Spanish parties are typed `04` with country `ES`**, where the export writes both empty. The reader accepts both:
  a NIF with no type is Spanish, an EU VAT number (type `02`) with no country takes the country of its prefix.
- **Non-EU "identifiers" are addresses or OSS numbers** (`PMB 90375`, `EU372041333`): kept as written, with
  `tax_id_not_vat`.
- **Clave `09` with Inversión del Sujeto Pasivo `N`** is how the export writes an intra-EU acquisition. The import
  follows the spec and reads reverse charge from the flag `S` only, so such a row imports as taxable at 0 % with
  `operation_type_assumed` and does not reach Modelo 349 key I until the user marks it reverse charge.

**Concept to account** (the reverse of section 5; also judgement). One account per concept, in
`EXPENSE_ACCOUNT_BY_CONCEPT` and `INCOME_ACCOUNT_BY_CONCEPT` (`app/core/libro_registro.py`). Where the forward table has
several accounts for a concept the plain case is chosen (G22: 629, G03: 602, G05: 642, G23: 662, I01: 705); where it has
none the nearest account is chosen (28 expense concepts and 4 income ones, pinned in `tests/test_libro_registro_codes.py`).
`G37`, the sample's software subscriptions, imports as 6294 (Material informático), the choice confirmed by the user;
6297 (subscriptions) was the alternative.
The amortization concepts (`GY8`, `G27`-`G33`, `G38`) import as non-subject gastos in 680-682.

**Still unverified:** that AEAT's own files, as opposed to ContaSimple's, read back through the same layout; the meaning
of the exemption causes `E1`-`E6` for the app (an exempt income imports as exempt with a warning); invoice types other
than `F1`, `F2` and `SF` (rectifying invoices are refused with `code_unknown`).
