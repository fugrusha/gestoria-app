# Foreign-currency invoices research (income and gastos in USD, later PLN and GBP)

Used by: `openspec/changes/add-foreign-currency-incomes/` (USD ingresos, already implemented) and
`openspec/changes/add-foreign-currency-expenses/` (USD service gastos, implemented). Both use a stored conversion
snapshot and a backend-derived euro base. Payments and exchange differences are not built yet.

Scope: an autónomo in estimación directa (normal or simplificada) and IVA régimen general (CNAE 6210) who issues
invoices in a currency other than the euro, today USD, possibly PLN and GBP later, and who may also receive
foreign-currency provider invoices. The questions are which rate and which date convert the amounts for IVA and for
IRPF (Modelo 130 and the annual return), how the difference between invoice and payment is taxed, what to do when no
rate exists for a day, and how to fetch the ECB rates.
Out of scope: the Modelo 100 itself, customs/importation IVA, crypto, hedging instruments, accounting for a
non-euro functional currency.

Originally researched 2026-11-18 from primary sources only (BOE, AEAT sede, DGT consultas vinculantes through PETETE,
ECB, Banco de España, EU Publications Office). **Service-expense review checked 2026-12-04**; section 2.4 records
the provisions and pages re-read, the strength of the evidence and its limits. Earlier live-data observations and
consulta readings retain their original date; they were not all repeated. Statements that no primary source confirms
are marked **UNVERIFIED** and listed again at the end.

## Sources used

| Short name | What it is | URL |
| --- | --- | --- |
| LIVA | Ley 37/1992 del IVA, BOE consolidated text (page shows last update 07/10/2026). Art. 79 was last amended 10/04/2022 (apartado Once is unchanged since 2002); art. 75 last amended 01/07/2021. | https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740 |
| RIVA | Real Decreto 1624/1992, Reglamento del IVA, BOE consolidated (last update shown 28/02/2026) | https://www.boe.es/buscar/act.php?id=BOE-A-1992-28925 |
| RFACT | Real Decreto 1619/2012, Reglamento de facturación, BOE consolidated (last update shown 31/03/2026) | https://www.boe.es/buscar/act.php?id=BOE-A-2012-14696 |
| LIRPF | Ley 35/2006 del IRPF, BOE consolidated | https://www.boe.es/buscar/act.php?id=BOE-A-2006-20764 |
| RIRPF | Real Decreto 439/2007, Reglamento del IRPF, BOE consolidated (last update shown 18/11/2026) | https://www.boe.es/buscar/act.php?id=BOE-A-2007-6820 |
| LIS | Ley 27/2014 del Impuesto sobre Sociedades, BOE consolidated | https://www.boe.es/buscar/act.php?id=BOE-A-2014-12328 |
| PGC | Real Decreto 1514/2007, Plan General de Contabilidad, BOE consolidated (last update shown 21/12/2024); NRV 11.ª "Moneda extranjera" and NRV 12.ª on IVA/other indirect taxes, checked 2026-12-04 | https://www.boe.es/buscar/act.php?id=BOE-A-2007-19884 |
| DIR | Directive 2006/112/EC, consolidated text 02006L0112-20250101 (EN), read from the EU Publications Office copy (the EUR-Lex page returns an empty challenge to non-browser fetches) | https://publications.europa.eu/resource/cellar/9257fb07-bcb0-11ef-91ed-01aa75ed71a1.0006.02/DOC_1 |
| PETETE | DGT "Doctrina Tributaria - Consultas Tributarias 1997-2026" (consultas vinculantes updated to 30/09/2026). The document endpoint refuses plain HTTP clients (401), so the full texts below were read through a browser session of `?num_consulta=` and the numbers, dates and quotes are from that text. | https://petete.tributos.hacienda.gob.es/consultas/ |
| AEAT-BI | AEAT sede, IVA "Cálculo de la base imponible de una factura" (page shows "Página actualizada: 13/octubre/2026") | https://sede.agenciatributaria.gob.es/Sede/iva/calculo-iva-repercutido-clientes/calculo-base-imponible.html |
| AEAT-MANUAL | AEAT Manual práctico IVA 2025, cap. 4, "Reglas especiales" of the base imponible ("Página actualizada: 29/septiembre/2026") | https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/manual-iva-2025/capitulo-04-sujetos-pasivos-repercusion-impositivo/importe-sobre-que-se-aplica-bi/entregas-bienes-prestaciones-servicios/reglas-especiales.html |
| ECB-REF | ECB page "Euro foreign exchange reference rates" (fetched 2026-11-18, shows rates dated 18 November 2026) | https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html |
| ECB-API | ECB Data Portal, API help "Data", "Status codes", "Useful tips" | https://data.ecb.europa.eu/help/api/data |
| ECB-DISC | ECB website "Disclaimer & Copyright" | https://www.ecb.europa.eu/services/disclaimer/html/index.en.html |
| BDE | Banco de España, "Estadísticas de tipos de cambio" | https://www.bde.es/webbe/en/estadisticas/temas/tipos-cambio.html |
| AEAT-SERV | AEAT, "Prestaciones de servicios": received cross-border B2B services and Spanish reverse charge; checked 2026-12-04 | https://sede.agenciatributaria.gob.es/Sede/iva/iva-operaciones-comercio-exterior/prestaciones-servicios.html |
| AEAT-TRIB | AEAT Manual práctico Renta 2025, "6. Tributos fiscalmente deducibles"; checked 2026-12-04 | https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/c07-rendimientos-actividades-economicas-estimacion-directa/fase-1-determinacion-rendimiento-neto/gastos-fiscalmente-deducibles/tributos-fiscalmente-deducibles.html |
| AEAT-360 | AEAT, Modelo 360/361: separate refund procedure, including VAT borne in other Member States; checked 2026-12-04 | https://sede.agenciatributaria.gob.es/Sede/procedimientoini/GZ09.shtml |
| AEAT-CASH | AEAT libros registro FAQ, IRPF cobros y pagos versus IVA criterio de caja; checked 2026-12-04 | https://sede.agenciatributaria.gob.es/Sede/iva/facturacion-registro/preguntas-frecuentes/cuestiones-especificas-criterio-cobros-pagos.html |

DGT consultas read in full on PETETE: V0933-17, V0992-16, V2630-17, V2026-20, V1615-25 (V3173-17 only opened to check
it does not discuss the rate). V0234-07 and V2466-08 are known only through the passage V2026-20 and V1615-25 quote from
them; V1740-17 is only cited there. None of these three was read on its own.

Not read: the Orden EHA/672/2007 (modelo 130) instructions for any currency note, the AEAT 303 and 130 form help,
Banco de España circulars on the legal status of its published rates, the ECB's legal decision on reuse of statistics
(if one exists), and any later EU consolidation than 01.01.2025.

---

## 1. IVA: conversion of the base and of the cuota

### 1.1 The rule in the law

**Answer.** LIVA art. 79, apartado **Once** (verbatim, BOE text read 2026-11-18): "Once. En las operaciones cuya
contraprestación se hubiese fijado en moneda o divisa distintas de las españolas, se aplicará el tipo de cambio
vendedor, fijado por el Banco de España, que esté vigente en el momento del devengo."

RFACT art. 12.1 (verbatim): "Los importes que figuran en las facturas podrán expresarse en cualquier moneda, a condición de
que el importe del Impuesto que, en su caso, se repercuta se exprese en euros, utilizando a tal efecto el tipo de cambio a
que se refiere el artículo 79.Once de la Ley del Impuesto."

So: the invoice may be in USD; only the **IVA cuota**, when there is one, must be shown in euros at the art. 79.Once
rate. The invoice need not show the euro base. RFACT art. 6.1.f asks for "todos los datos necesarios para la
determinación de la base imponible ... tal y como ésta se define por los artículos 78 y 79 de la Ley del Impuesto" and
6.1.h for the cuota "que deberá consignarse por separado", so the data needed for the conversion (the rate and its date)
are the natural content; art. 6 does not name the rate.

Libros registro: RIVA art. 68.1 (verbatim): "Las anotaciones registrales deberán hacerse expresando los valores en euros.
Cuando la factura se hubiese expedido en una unidad de cuenta o divisa distinta del euro, tendrá que efectuarse la
correspondiente conversión para su reflejo en los libros registro." It does not say which rate; reading it with art. 79.Once
is natural but is an inference (**UNVERIFIED**).

AEAT repeats art. 79.Once on its pages: AEAT-BI "Si la operación es en moneda extranjera, se aplicará el tipo de cambio
vendedor, fijado por el Banco de España, que esté vigente en el momento del devengo" and AEAT-MANUAL "Cuando la
contraprestación se fije en moneda o divisa distinta de las españolas, se aplica el tipo de cambio vendedor ..." (the
rest of the sentence was read only as paraphrase by the fetch tool, same content as the law).

**Services outside Spain.** A USD invoice to a customer outside the EU, or an EU business customer, is normally not
localised in Spain (LIVA art. 69.Uno.1.º, see the 349 research), so there is no cuota and art. 12.1's euro-cuota
requirement has nothing to bite on. The conversion still matters for the euro base in the libros registro (RIVA art. 68.1)
and for IRPF. How the 303 asks for such bases was not researched (**UNVERIFIED**).

**Source(s).** LIVA art. 79.Once; RFACT arts. 6.1.f, 6.1.h, 12.1; RIVA art. 68.1; AEAT-BI; AEAT-MANUAL.

### 1.2 Which date: devengo

**Answer.** The rate is the one "vigente en el momento del devengo". LIVA art. 75 for services (verbatim extracts):
- Uno.2.º: "En las prestaciones de servicios, cuando se presten, ejecuten o efectúen las operaciones gravadas."
- Dos: "No obstante lo dispuesto en el apartado anterior, en las operaciones sujetas a gravamen que originen pagos
  anticipados anteriores a la realización del hecho imponible el impuesto se devengará en el momento del cobro total o
  parcial del precio por los importes efectivamente percibidos." (the second paragraph excludes the art. 25 goods
  deliveries.)
- Uno.7.º: "En los arrendamientos, en los suministros y, en general, en las operaciones de tracto sucesivo o continuado,
  en el momento en que resulte exigible la parte del precio que comprenda cada percepción." (with a 31 December devengo
  when no price or no due date was agreed, or one over a year).
- Uno.2.º also has a 31 December devengo for continuous services lasting over a year without advance payments, but only
  where the recipient is the liable person (art. 84.Uno.2.º and 3.º).

Consequences for a USD invoice:
- A service performed in March and paid in May: devengo in March (performance), so the rate is the March one, not the
  payment day's. The invoice date does not move the devengo (it may be issued by the 15th of the next month for a
  business recipient, RFACT art. 11.1, read in the 349 research).
- A prepayment: devengo at collection "por los importes efectivamente percibidos", so the part received uses the rate of
  that collection date, and the rest is converted at the later devengo. That each tranche gets its own rate is my reading
  of "por los importes efectivamente percibidos" (**UNVERIFIED** as an AEAT statement).
- Recurring services (retainers billed monthly): devengo when each part is due.

Nothing read says the IVA base is later corrected when the actual payment, in euros, differs from the devengo-date
conversion (no FX adjustment for IVA). LIVA art. 80 (modification of the base) was not read for this, so the statement
"an exchange difference never changes the IVA" is an inference (**UNVERIFIED**).

**Source(s).** LIVA art. 75.Uno.2.º, 75.Uno.7.º, 75.Dos; RFACT art. 6.1.i (the date of the operation or of the advance
payment goes on the invoice when it differs from the issue date).

### 1.3 Which rate: Banco de España or ECB

**Answer.** The text of art. 79.Once names a rate that the Banco de España no longer fixes, and the DGT has said so in a
binding consulta.

- Banco de España today: BDE says its rates are "official euro exchange rates, supplied by the European Central Bank"
  and links to the ECB's reference-rate page. The page was read through the fetch tool; it mentions no selling rate
  ("tipo de cambio vendedor") and no tax use. It also says the monthly euro rates are published for informational
  purposes only and that their use for transactional purposes is discouraged (that sentence was read in the fetch
  tool's summary, not copied verbatim by me). I found no Banco de España publication of a "tipo de cambio vendedor".
  Whether one exists somewhere else on bde.es: **UNVERIFIED**.
- Directive art. 91(2) (EN, consolidated 01.01.2025): the exchange rate "shall be the latest selling rate recorded, at the
  time VAT becomes chargeable, on the most representative exchange market or markets of the Member State concerned, or
  a rate determined by reference to that or those markets, in accordance with the rules laid down by that Member State."
  Then (amendment marker M9): "Member States shall accept instead the use of the latest exchange rate published by the
  European Central Bank at the time the tax becomes chargeable. Conversion between currencies other than the euro shall be
  made by using the euro exchange rate of each currency. Member States may require that they be notified of the exercise
  of this option by the taxable person."
- **V2630-17** (DGT, 16/10/2017, normativa "Ley 37/1992 art. 79-Once"; a company asked whether it could use a source other
  than the ECB, specifically "Bloomberg BFIX Frankfurt 2 PM"). The DGT quoted art. 91.2 of the Directive and art. 79.Once
  and answered: "este precepto no resulta aplicable en sus propios términos en la actualidad ya que el Banco de España no
  es la autoridad competente para fijar el tipo de cambio de la moneda oficial española, el euro, sino que es el Banco
  Central Europeo ... el encargado de publicar los tipos de cambio de referencia del euro respecto al resto de divisas."
  It records the ECB note of 7 December 2015 that the rates "se publican para servir de referencia a título meramente
  informativo y no para su uso en operaciones", and concludes: "será admisible la utilización de aquellas fuentes de
  publicación de tipos de cambio que reúnan ciertas características tales como que sean representativos, que no presenten
  diferencias significativas respecto de los tipos de cambio de referencia que publica el BCE, que dichas fuentes sean de
  uso generalizado y aceptados para la conversión de divisas, que sean de fácil acceso y por último, que sean utilizadas de
  manera recurrente y mantenida en el tiempo por el sujeto pasivo."

So the ECB reference rate is the benchmark the DGT measures other sources against, and the Directive obliges Spain to
accept the ECB's "latest rate published". They are interchangeable in the sense that the DGT does not accept a rate that
differs significantly from the ECB's. The DGT answer is a consulta vinculante for the consultante; it is the closest
primary statement, not a general rule. Two points the sources do not settle:
- whether Spain makes use of the ECB rate conditional on notifying the AEAT (the Directive lets states ask for it; no
  Spanish text read mentions it): **UNVERIFIED**.
- the AEAT pages (AEAT-BI, AEAT-MANUAL, both updated in autumn 2026) still say "fijado por el Banco de España", with no
  mention of the ECB. The ECB, not the Banco de España, is the source of the daily rates in practice (BDE republishes them).

**Source(s).** LIVA art. 79.Once; DIR art. 91(2); PETETE V2630-17; BDE; AEAT-BI; AEAT-MANUAL.

---

## 2. IRPF and Modelo 130

### 2.1 Which rule governs

**Answer.** Chain of references (all verbatim from the BOE text):
- LIRPF art. 28.1: "El rendimiento neto de las actividades económicas se determinará según las normas del Impuesto sobre
  Sociedades, sin perjuicio de las reglas especiales contenidas en este artículo, en el artículo 30 de esta Ley para la
  estimación directa, y en el artículo 31 de esta Ley para la estimación objetiva."
- LIRPF art. 14.1.b): "Los rendimientos de actividades económicas se imputarán conforme a lo dispuesto en la normativa
  reguladora del Impuesto sobre Sociedades, sin perjuicio de las especialidades que reglamentariamente puedan
  establecerse."
- LIS art. 10.3: in estimación directa the base is the accounting result "determinado de acuerdo con las normas previstas
  en el Código de Comercio, en las demás leyes relativas a dicha determinación y en las disposiciones que se dicten en
  desarrollo de las citadas normas" (that is, the PGC).
- LIS art. 11.1: "Los ingresos y gastos derivados de las transacciones o hechos económicos se imputarán al período
  impositivo en que se produzca su devengo, con arreglo a la normativa contable, con independencia de la fecha de su pago
  o de su cobro, respetando la debida correlación entre unos y otros."

So, under the ordinary accrual criterion, IRPF follows the accounting date (devengo), not the cobro or pago,
and the euro amount follows the PGC. This is not a denial of the elective IRPF cobros y pagos exception in
RIRPF art. 7.2; see the scope qualification in section 2.4.

PGC, NRV 11.ª "Moneda extranjera" (verbatim extracts):
- 1: "Una transacción en moneda extranjera es aquélla cuyo importe se denomina o exige su liquidación en una moneda distinta
  de la funcional." and "Se presumirá, salvo prueba en contrario, que la moneda funcional de las empresas domiciliadas en
  España es el euro."
- 1.1 (initial valuation): "Toda transacción en moneda extranjera se convertirá a moneda funcional, mediante la aplicación
  al importe en moneda extranjera, del tipo de cambio de contado, es decir, del tipo de cambio utilizado en las
  transacciones con entrega inmediata, entre ambas monedas, en la fecha de la transacción, entendida como aquella en la
  que se cumplan los requisitos para su reconocimiento." And: "Se podrá utilizar un tipo de cambio medio del periodo (como
  máximo mensual) para todas las transacciones que tengan lugar durante ese intervalo, en cada una de las clases de moneda
  extranjera en que éstas se hayan realizado, salvo que dicho tipo haya sufrido variaciones significativas durante el
  intervalo de tiempo considerado."
- 1.2.1 (monetary items, which include "los préstamos y partidas a cobrar, los débitos y partidas a pagar" and cash):
  "Al cierre del ejercicio se valorarán aplicando el tipo de cambio de cierre, entendido como el tipo de cambio medio de
  contado, existente en esa fecha. Las diferencias de cambio, tanto positivas como negativas, que se originen en este
  proceso, así como las que se produzcan al liquidar dichos elementos patrimoniales, se reconocerán en la cuenta de
  pérdidas y ganancias del ejercicio en el que surjan."
- 1.b lists among non-monetary items "los anticipos a cuenta de compras o ventas"; 1.2.2.1 values non-monetary items at
  historic cost "aplicando el tipo de cambio de la fecha de la transacción" (no later revaluation for exchange).

**Source(s).** LIRPF arts. 14.1.b), 28.1; LIS arts. 10.3, 11.1; PGC NRV 11.ª, apartados 1, 1.1, 1.2.1, 1.2.2.1.

### 2.2 DGT position on date and on the exchange difference

**Answer.** Two binding consultas, both read in full:

**V0992-16** (DGT, 14/03/2016, LIRPF art. 28). A person was paid in dollars for advertising space on a YouTube channel
(the consulta classifies it as an economic activity). On the date the DGT writes: "al efectuarse los pagos por los
espacios publicitarios en dólares, la fecha de cambio (a euros) a tener en cuenta, a efectos de la tributación de los
rendimientos en el impuesto, será la de su imputación temporal." Then it goes through LIRPF art. 14.1.b) and LIS art.
11.1 and concludes: "Por tanto, a efectos de la tributación de los rendimientos objeto de consulta, será la fecha de
devengo la que deberá tenerse en cuenta para realizar el cambio de dólares a euros." The same consulta states, for
the application of LIRPF art. 28.1 and the LIS, that it applies to an activity in estimación directa "(cualquiera que sea
su modalidad: normal o simplificada)" (said in its gasto-deductibility part).

**V0933-17** (DGT, 12/04/2017, LIRPF art. 28). The facts match the app's income use case: a self-employed person "emite facturas en moneda
extranjera por encontrarse sus clientes fuera de la Unión Europea", receives the amounts in an euro account "al tipo de
cambio del día de cobro", and may be paid in a different quarter from the invoice. Asked "a qué tipo de cambio debe indicar
las cantidades facturadas en moneda extranjera" for the modelo 130 and the annual return, the DGT answered through the
chain in 2.1 (LIRPF art. 28.1, LIS art. 10.3, PGC NRV 11.ª 1.1 and 1.2.1) and concluded: "las posibles diferencias que, por
aplicación de los criterios de valoración establecidos en la normativa contable, puedan surgir como consecuencia de la
fluctuación de la moneda extranjera en la que se facturan las operaciones realizadas en el ejercicio de una actividad
económica, originadas entre el momento del reconocimiento contable de la transacción y su posterior liquidación en euros
(cuando ambas tengan lugar en el mismo ejercicio económico), o entre el momento del reconocimiento contable de la
transacción y la fecha de cierre del ejercicio y entre el valor ajustado a dicha fecha de cierre y el momento de liquidación
de la operación (cuando la transacción y su liquidación tengan lugar en distintos ejercicios), tienen la consideración de
un ingreso o un gasto que se integra en la determinación del rendimiento de la actividad económica."

V0933-17 does not state in a sentence of its own which day converts the invoice: it quotes NRV 11.ª 1.1 (spot rate at the
transaction date, monthly average allowed) and calls the later difference an ingreso or gasto. Together with V0992-16
(devengo date) the reading is: **the invoice is converted at the devengo/transaction date**; the **difference** between that
and the euros actually received, and the year-end revaluation of an unpaid receivable, are **part of the rendimiento of
the activity** (ingreso or gasto), not a ganancia or pérdida patrimonial.

**Contrast outside an activity.** V2026-20 (19/06/2020) and V1615-25 (15/09/2025) quote V2466-08 on a foreign-currency
deposit: "Siempre que no se desarrollen en el ámbito de una actividad económica, las diferencias producidas por el cambio de
moneda extranjera a nacional, generan una ganancia o pérdida patrimonial ..." and LIRPF art. 14.2.e) (verbatim in the BOE
text): "Las diferencias positivas o negativas que se produzcan en las cuentas representativas de saldos en divisas o en
moneda extranjera, como consecuencia de la modificación experimentada en sus cotizaciones, se imputarán en el momento del
cobro o del pago respectivo." That is the regime of private foreign-currency holdings. The wording "siempre que no se
desarrollen en el ámbito de una actividad económica" supports leaving the autónomo's differences out of it, but no
consulta read applies art. 14.2.e) to the autónomo's own USD balance. A USD balance kept after the invoice is collected
(for example a USD account used for the business, converted to EUR later): treated as part of the activity or as
patrimonial: **UNVERIFIED**.

**Gastos.** Neither consulta deals with a provider's foreign-currency expense invoice. The phrase "ingreso o un gasto"
in V0933-17 describes the exchange difference on the income-side facts; it is **not** expense-specific conversion
evidence. The general statutory/accounting rules themselves cover expenses (LIS art. 11.1 expressly says
"ingresos y gastos"; PGC NRV 11.ª says "toda transacción"). Their application and the absence of a directly
verified service-expense currency consulta are separated in section 2.4.

**Source(s).** PETETE V0992-16, V0933-17, V2026-20, V1615-25 (the last two for the contrast); LIRPF art. 14.2.e).

### 2.3 Does estimación directa simplificada change anything

**Answer.** No, on the sources read. LIRPF art. 30.1 gives estimación directa two modalities, normal and simplificada. RIRPF
art. 30 (verbatim): the net income in the simplificada "se determinará según las normas contenidas en los artículos 28 y
30 de la Ley del Impuesto, con las especialidades siguientes", and the two specialities are straight-line depreciation
tables (1.ª) and the 5 % provisions and gastos de difícil justificación up to EUR 2,000 a year (2.ª). Nothing about
currency or timing. V0992-16 says the LIS route applies to both modalities, and RIRPF art. 110.1.a) takes the 20 % pago
fraccionado of the rendimiento neto "en cualquiera de sus modalidades". So the invoice conversion and the exchange
differences are the same in normal and simplificada. The consultas speak of the "ejercicio económico" closing, which
for an autónomo is the calendar year; whether a quarterly 130 must include a closing revaluation at 31 March, 30 June or
30 September is not said: **UNVERIFIED** (see open questions).

**Source(s).** LIRPF art. 30.1; RIRPF arts. 30 and 110.1.a); PETETE V0992-16, V0933-17.

### 2.4 USD service expenses: initial valuation and foreign-tax boundary

**Checked 2026-12-04 for `add-foreign-currency-expenses`, tasks 1.1–1.2.** This review concerns the initial
recognition of a service invoice base under ordinary accrual, not a payment-reconciliation or complete
foreign-tax accounting feature.

#### Confirmed general provisions that include expenses

- **Initial valuation:** PGC NRV 11.ª 1.1, re-read at the [BOE PGC source](https://www.boe.es/buscar/act.php?id=BOE-A-2007-19884),
  says "**Toda transacción en moneda extranjera**" is converted at the spot rate on the transaction date,
  defined as the date the recognition requirements are met (full extract in 2.1). This is a general rule,
  not restricted to sales. A USD service expense initially recognized on one date therefore uses that
  transaction-date conversion, rather than automatically taking the later EUR card/bank debit.
- **IRPF bridge and timing:** [LIRPF arts. 28.1 and 14.1.b](https://www.boe.es/buscar/act.php?id=BOE-A-2006-20764)
  and [LIS arts. 10.3 and 11.1](https://www.boe.es/buscar/act.php?id=BOE-A-2014-12328), re-read, provide the
  accounting bridge and expressly require accrual of "**ingresos y gastos**", independently of payment/collection.
  The law supports the general expense rule directly; an income consulta is not needed to turn "gastos" into law.
- **Invoice date is not a universal recognition date.** Service performance/consumption and any required
  period allocation must be assessed from the facts. An invoice issued on 5 April for a service accrued on
  31 March does not, just by being issued later, make 5 April the accounting transaction date. An editable
  lookup date can accommodate a different conversion date; it cannot itself allocate expense across periods.
- **IVA has its own devengo:** [LIVA arts. 79.Once and 75.Uno.2.º, Uno.7.º and Dos](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740),
  re-read, require the rate in force at IVA devengo: ordinarily service performance, with distinct rules
  for recurring/exigible amounts, advances and certain long-running reverse-charge services (section 1.2).
  A later settlement is not the ordinary IVA conversion event. Accounting recognition and IVA devengo
  must not be declared identical for every service merely because the app stores one rate.
- **Later FX is real, but separate:** PGC NRV 11.ª 1 includes payables among monetary items; 1.2.1 requires
  closing/settlement exchange differences in profit or loss. The initial snapshot does not abolish those
  obligations or prove a complete Modelo 130/annual calculation. Payments, spreads, FX entries and revaluation
  remain later scope; the quarterly handling remains unresolved.
- **Accrual assumption:** [RIRPF art. 7.2](https://www.boe.es/buscar/act.php?id=BOE-A-2007-6820), re-read,
  allows eligible taxpayers to elect cobros y pagos. AEAT-CASH also distinguishes that election from ordinary
  IVA and IVA criterio de caja. This review does not verify currency conversion for that election, advances
  or a mixed cash/accrual regime. "Not the payment date" here is qualified by ordinary accrual, not a rule
  for every autónomo.

#### Expense-specific evidence, and what was not verified

AEAT-SERV explicitly addresses a Spanish-TAI business **receiving** a service from a business in another country:
under the general B2B rule it is subject to Spanish IVA, normally settled by the recipient through reverse charge,
with deduction only when arts. 92 et seq. are satisfied. It also describes service-location exceptions. This
is direct received-service evidence for **IVA classification**, not an express ruling on the IRPF USD rate.
USD currency alone establishes neither the supplier's country nor the tax treatment.

No expense-specific DGT consulta on initial conversion of these USD service invoices was read in full in this
review. Searches for provider/received invoices and foreign-currency expenses did not yield a verified primary
answer for this scope. The [V0933-17](https://petete.tributos.hacienda.gob.es/consultas/?num_consulta=V0933-17)
endpoint returned the JavaScript search shell on 2026-12-04, not the ruling text; the full-text readings in
2.2 remain dated 2026-11-18. V0933-17 and V0992-16 are **income-side corroboration only**. Absence of a verified
expense consulta is an evidence limit, not a finding that the general provisions exclude expenses.

#### Foreign taxes: exclusion from this feature, not a blanket IRPF prohibition

- [LIVA art. 92.Uno](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740#a92), re-read, limits the Spanish
  deduction to relevant IVA quotas "**devengadas en el mismo territorio**". A foreign VAT/sales-tax line
  is not converted into deductible **Spanish IVA** by converting its currency. A provider established
  abroad may, however, charge Spanish IVA in a qualifying case; currency or foreign address alone is not the test.
- LIVA art. 117 bis and AEAT-360 provide a separate route for eligible VAT refunds from other Member States.
  They do not establish that every foreign tax is recoverable, that a wrongly charged tax should be
  expensed, or that a third-country sales tax follows the same refund route.
- PGC **NRV 12**, re-read at the PGC URL above, says non-deductible input IVA forms part of the acquisition
  price of assets **and services**, and extends those rules, where applicable, to other indirect taxes
  not directly recoverable from the tax authority. AEAT-TRIB likewise distinguishes deductible input IVA
  (not an IRPF expense) from non-deductible input IVA (expense, or asset cost recovered through depreciation).
  These are **general provisions**, not a foreign-tax-specific deductibility ruling. Consequently, it
  would be wrong to say that foreign taxes can **never** contribute to an IRPF expense/cost; recoverability,
  correct charging, business connection and the applicable deduction rules need separate checking.
- **Product boundary:** `original_amount` is the provider's **pre-tax service base**, not invoice total,
  foreign-tax-inclusive cost or bank debit. This change has no field/workflow to classify or recover foreign
  taxes or increase cost by them. Do not enter foreign VAT/sales tax as Spanish IVA or silently fold it into
  that pre-tax field. An invoice requiring such treatment needs separate review outside this slice.
  The existing reverse-charge self-assessment gap and lack of supplier euro-cuota overrides remain unchanged.

**Reconciliation / stop check.** The sources support preserving an initial valuation snapshot for a single
recognized service base; none read requires a live-rate refresh on later edits or reports. This supports
the bounded product convention in design decision 6, **not** an unconditional legal safe harbour for every
service invoice. A case needing multiple devengos, separate IVA/accounting rates or period allocations
cannot be made correct merely by changing the one lookup date. Those cases and cash-regime conversion
remain unverified/unsupported here; if they are intended to be handled by this single record, pause and
revise the design before implementation. No newly verified source forces a change to the bounded initial-snapshot
contract; the date, intraday/weekend and foreign-tax qualifications must remain visible.

---

## 3. Days with no published rate (weekends, holidays)

**Answer.** No official convention was found in any source read. What exists:
- The text of the Directive itself speaks of "the latest exchange rate published by the European Central Bank at the time
  the tax becomes chargeable" (art. 91(2), second subparagraph) and of "the latest selling rate recorded", and LIVA says the
  rate "vigente en el momento del devengo". "Latest" and "vigente" lead naturally to the last published working-day rate.
  That is an inference from the wording, no AEAT or DGT statement says "día hábil anterior" (**UNVERIFIED**). PETETE searches
  I ran (free text on "día hábil anterior" with "tipo de cambio", and on "último tipo de cambio publicado") returned no
  consulta that states the convention for a day without a rate.
- NRV 11.ª 1.1 requires the spot rate "en la fecha de la transacción" and allows a period average "(como máximo mensual)"
  unless the rate varied significantly. It says nothing about non-trading days.
- Observed ECB data (queried 2026-11-18, see section 4): no observation for Saturday 14 and Sunday 15 November 2026, none for
  25 and 26 December 2025, 1 January 2026, 3 April 2026 (Good Friday), 6 April 2026 (Easter Monday) and 1 May 2026, but one
  for 12 October 2026 (a Spanish national holiday). ECB-REF says the rates are updated "every working day, except on TARGET
  closing days", so the ECB calendar, not the Spanish one, decides.

**Source(s).** DIR art. 91(2); LIVA art. 79.Once; PGC NRV 11.ª 1.1; ECB-REF; ECB API queries in section 4.

---

## 4. ECB data access (daily reference rates)

### 4.1 Endpoint and format

**Answer.** The SDMX 2.1 REST web service of the ECB Data Portal (ECB-API): `protocol://wsEntryPoint/resource/flowRef/key?parameters`,
https only, entry point `data-api.ecb.europa.eu/service/`, resource `data`, dataflow `EXR`. The series key is
`FREQ.CURRENCY.CURRENCY_DENOM.EXR_TYPE.EXR_SUFFIX`, so `D.USD.EUR.SP00.A` is the daily US dollar spot (reference) rate
against the euro. `+` is OR and an empty position is a wildcard (ECB-API).

Fetched on 2026-11-18, HTTP 200:

```
GET https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?lastNObservations=5&format=csvdata

KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE,OBS_STATUS,OBS_CONF,... (32 columns)
EXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-13,1.1052,A,F,... TITLE "US dollar/Euro ECB reference exchange rate", TITLE_COMPL "ECB reference exchange rate, US dollar/Euro, 2.15 pm (C.E.T.)", UNIT USD, DECIMALS 4
EXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-16,1.1014,A,F,...
EXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-17,1.0989,A,F,...
EXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-18,1.0968,A,F,...
```

Compact form, three currencies in one call (`D.USD+PLN+GBP.EUR.SP00.A`, `startPeriod=2026-11-09`, `endPeriod=2026-11-18`,
`format=csvdata`), only the useful columns shown:

```
EXR.D.USD.EUR.SP00.A,2026-11-17,1.0989,A
EXR.D.USD.EUR.SP00.A,2026-11-18,1.0968,A
EXR.D.PLN.EUR.SP00.A,2026-11-18,4.4118,A
EXR.D.GBP.EUR.SP00.A,2026-11-18,0.8329,A
```

- **Direction.** The value is units of foreign currency per 1 EUR ("All currencies quoted against the euro (base currency)",
  ECB-REF), so 1 EUR = 1.0968 USD and a USD amount is converted to euros by dividing by the rate.
- **Formats** (ECB-API): `format=csvdata` (CSV), `jsondata` (JSON), `structurespecificdata` (SDMX-ML 2.1 structure specific),
  `genericdata` (SDMX-ML 2.1 generic, the default). Without `format` the response was `application/vnd.sdmx.genericdata+xml;version=2.1`.
  Content negotiation by `Accept` also works (accepted types listed by the server: `text/csv`, `application/json`,
  `application/vnd.sdmx.data+json;version=1.0.0-wd`, `application/vnd.ecb.data+csv;version=1.0.0`, SDMX-ML types);
  a request for `application/vnd.sdmx.data+csv` was refused (406 body). The JSON form carries the series under
  `dataSets[0].series["0:0:0:0:0"].observations` indexed by position, with dates in `structure.dimensions.observation`.
- **Parameters** (ECB-API): `startPeriod`, `endPeriod` (`YYYY-MM-DD` for daily data), `updatedAfter`, `firstNObservations`,
  `lastNObservations`, `detail`, `includeHistory`; `If-Modified-Since` gives a 304 when nothing changed.
- **Coverage.** USD, PLN and GBP are all in the daily set (ECB-REF lists 29 currencies; the three keys returned data above).
- **History.** All three series start on 1999-01-04 (`firstNObservations=3` returned USD 1.1789, PLN 4.0712 and GBP 0.7111 for
  1999-01-04). Decimals: the USD series carries `DECIMALS=4`; GBP showed five decimals (0.83545, 0.83618) in the same
  week, so store the rate as a decimal string, never as a float and without rounding it to four places.
- **Publication time** (ECB-REF): "usually updated at around 16:00 CET every working day, except on TARGET closing days",
  from "the daily concertation procedure between central banks across Europe, which normally takes place around 14:10
  CET". The title text in the CSV says "2.15 pm (C.E.T.)". The 18 November response was prepared at 15:02 UTC
  (`last-modified: 14:57:17 GMT`), that is about 15:57 CET. A rate dated D is therefore not there in the morning of D.
- **No data.** ECB-API documents a 404 "No results found". For a range with no observation (14 and 15 November 2026, csvdata)
  I got HTTP 200 and an empty body, so a client must treat an empty result as "no rate for these dates" and not rely on the status.
- Status codes documented (ECB-API): 200, 304, 400, 404, 406, 500, 501, 503. The ECB-API pages list no 429.
- Other ECB downloads (ECB-REF): latest rates as PDF, CSV (.zip), XML and RSS; time series as CSV (.zip), XML, XML for the
  last 90 days and SDMX-ML. The page does not state a start date.
- Banco de España republishes the ECB rates in PDF, Excel, CSV and HERMES (BDE); it is a second, convenient mirror, not a
  different rate.

### 4.2 Rate limits, terms of use, licence

- **Rate limits.** None found in ECB-API (overview, status codes, useful tips). "Useful tips" says only that the ECB gives
  no support for the third-party tools shown. No fair-use or throttling text was read, no `RateLimit` header came back, and
  a repeated burst of about twenty requests during this research was all answered. Documented limits, if any:
  **UNVERIFIED**. The response carries `cache-control: max-age=30`.
- **Licence / reuse.** I did not find a statistics-specific licence on the pages read. ECB-DISC (website-wide copyright) states
  "Copyright © for the entire content of this website: European Central Bank", requires that the ECB be cited as source,
  that changes be stated explicitly, and that a publisher who sells a product containing the information tell buyers it is
  available free on the site (paraphrase from the fetch tool; I did not read the page myself). Whether the Data Portal has its
  own terms, and the exact reuse licence: **UNVERIFIED**. For a private tool the practical consequence is to keep "ECB" as the
  stored source name of each rate.
- **Caveat on use.** ECB-REF, verbatim: "The reference rates are published for information purposes only. Using the rates for
  transaction purposes is strongly discouraged." On the same page the ECB says the rates are updated at about 16:00 CET and
  that EUR/RUB has been suspended since 1 March 2022. V2630-17 quotes an older ECB note (7 December 2015) with the same meaning
  ("se publican para servir de referencia a título meramente informativo y no para su uso en operaciones"). The caveat is about
  using the rate to *trade* (to buy or sell currency at it). The DGT and the Directive still accept the same rate as a *tax*
  conversion rate (sections 1.3 and 2): DIR art. 91(2) requires Member States to accept it for IVA, and the DGT measures
  alternative sources against it in V2630-17.

**Source(s).** ECB-API (overview, content negotiation, status codes, useful tips); ECB-REF; ECB-DISC; BDE; V2630-17; live
queries on 2026-11-18.

---

## Summary: verified and unverified

| Item | Status | Basis |
| --- | --- | --- |
| LIVA art. 79.Once text (Banco de España selling rate in force at devengo) | **VERIFIED** | BOE, plus AEAT-BI and AEAT-MANUAL repeat it |
| RFACT art. 12.1 (invoice in any currency, IVA cuota in euros at the 79.Once rate) | **VERIFIED** | BOE text |
| RIVA art. 68.1 (libros registro in euros, conversion of foreign-currency invoices) | **VERIFIED** (rate to use not stated) | BOE text |
| IVA devengo of services: performance, advance payments on collection, recurring on exigibility | **VERIFIED** | LIVA art. 75 |
| Banco de España no longer fixes the euro rate; ECB reference rate is the benchmark | **VERIFIED** for the DGT's view | V2630-17 |
| Spain must accept the ECB's latest published rate for IVA | **VERIFIED** (the Directive); Spanish notification requirement not found | DIR art. 91(2) |
| AEAT or DGT general statement accepting ECB rates for any taxpayer | **UNVERIFIED** (only one binding consulta, on another source) | V2630-17 |
| Banco de España publishes a "tipo de cambio vendedor" today | **UNVERIFIED** (page mentions none) | BDE |
| IRPF activity income converts on the devengo / transaction date, not on cobro | **VERIFIED** (one consulta states it; the PGC states the transaction date) | V0992-16, LIS art. 11.1, PGC NRV 11.ª 1.1 |
| Exchange difference invoice vs payment (and year-end revaluation) is part of the rendimiento | **VERIFIED** general accounting rule; cited DGT facts are income-side | PGC NRV 11.ª 1.2.1; V0933-17 |
| Private foreign-currency differences are ganancias/pérdidas patrimoniales | **VERIFIED** (outside an activity) | LIRPF art. 14.2.e), V2466-08 quoted in V2026-20 |
| Estimación directa simplificada adds no currency rule | **VERIFIED** (nothing in art. 30 RIRPF) | RIRPF art. 30, V0992-16 |
| Initial foreign-currency expense valuation at recognition-date spot rate, ordinary accrual | **VERIFIED general provisions**, re-read 2026-12-04; not an expense-specific DGT ruling | PGC NRV 11.ª 1.1; LIRPF arts. 28.1/14.1.b; LIS arts. 10.3/11.1 |
| DGT ruling specifically deciding conversion of USD service expenses | **UNVERIFIED**; income consultas do not decide it directly | section 2.4 |
| Foreign VAT/sales tax is not deductible Spanish input IVA merely because converted to EUR | **VERIFIED general territorial boundary**, checked 2026-12-04 | LIVA art. 92.Uno; art. 117 bis / AEAT-360 distinguish refunds |
| Non-recoverable indirect tax may contribute to service/asset cost, subject to tax rules | **VERIFIED general accounting rule**; no blanket foreign-tax IRPF decision | PGC NRV 12; AEAT-TRIB; section 2.4 |
| Year-end (31 December) revaluation applies to an autónomo's USD receivables | **UNVERIFIED** in practice for a quarterly 130 | V0933-17 states the principle |
| Official rule when no rate exists (weekend, holiday) | **UNVERIFIED** (no source found); "latest published" is an inference | DIR art. 91(2) wording |
| ECB EXR endpoint, key, CSV/JSON/XML formats, USD/PLN/GBP coverage, history from 1999-01-04 | **VERIFIED** | fetched 2026-11-18 |
| ECB "for information purposes only" caveat text | **VERIFIED** | ECB-REF |
| ECB rate limits and a data-specific reuse licence | **UNVERIFIED** (none found) | ECB-API, ECB-DISC |

## Open questions

- [ ] Which date inside the devengo month or day counts when a rate is not published for it (weekend, TARGET closing day)?
      Previous working day is the natural reading of "latest published" but no AEAT or DGT text says so.
- [ ] The ECB rate for date D appears at about 16:00 CET. Is "the latest rate published at the time the tax becomes chargeable"
      the rate dated D or D-1 for a devengo that happens earlier on D? The sources speak in days, not hours.
- [ ] Does Spain require the taxable person to notify the use of the ECB rate (DIR art. 91(2) allows it), and has the AEAT
      reflected the DGT's V2630-17 view in its manuals (the pages read still cite only the Banco de España)?
- [ ] Is a monthly or quarterly average ECB rate acceptable for IVA (it is allowed for accounting by NRV 11.ª 1.1)? Not read for IVA.
- [ ] A USD invoice paid in several tranches or an invoice partly prepaid: confirm tranche-by-tranche rates for IVA (art. 75.Dos)
      and the treatment of an advance as non-monetary for IRPF (NRV 11.ª 1.b, "anticipos a cuenta de ... ventas").
- [ ] Quarterly Modelo 130 and exchange differences: must unpaid USD receivables be revalued at each quarter end, or only at
      the 31 December closing, and does the autónomo in simplificada do it at all in practice?
- [ ] USD money kept in a foreign-currency account after collection: rendimiento of the activity or ganancia patrimonial (LIRPF
      art. 14.2.e)?
- [ ] Find a directly verified DGT ruling on initial USD service-expense conversion, including the ECB reference-rate
      convention for IRPF. The general recognition-date rule already covers expenses (section 2.4); this is a narrower
      evidence gap, not a claim that expense valuation has no legal basis.
- [ ] Determine foreign-tax recoverability/cost/deductibility case by case before adding foreign-tax support; no foreign-tax
      refund, correction or IRPF deduction workflow is verified by this feature.
- [ ] Verify currency treatment for the RIRPF art. 7.2 cash election and for service invoices needing separate IVA/accounting
      rates, multiple accruals or period allocations. A single stored snapshot does not resolve those cases.
- [ ] A credit note or a price reduction on a USD invoice: which rate (the original's, or the new devengo's)? Not researched.
- [ ] How the 303 treats the euro base of non-subject USD services (which casilla and any conversion rule); not researched.
- [ ] ECB: documented API limits, data-specific licence and terms, and the behaviour of an empty range (documented 404, observed
      200 with an empty body).
- [ ] The Modelo 130 form instructions and the AEAT 303 form help were not read for any currency note.

## What this means for the app

**Status checked against the change's observed implementation, 2026-12-04:** USD incomes already have currency,
original amount, rate/date/source snapshots, ECB lookup/manual override and backend-derived euro bases.
`add-foreign-currency-expenses` now implements the corresponding USD **service-base** slice, including
euro-cost asset validation and euro-only reporting/export/import compatibility.
Payments, bank/card spreads, FX gains/losses and revaluation remain unimplemented. The following reconciles the
research with that bounded design; it is a product convention, not a verified universal tax rule.

1. **Separate three meanings of date.** Legal transaction/IVA devengo comes from the facts and the relevant rules.
   The form's **editable lookup date** defaults to the invoice/expense date for convenience, not because invoice
   date always equals legal accrual. The stored `exchange_rate_date` is the **observation date actually used**
   (or the declared date for a manual rate), which can differ from both. The five-field snapshot does not separately
   persist the originally requested lookup date or introduce a new accrual-period field. Reporting still follows
   the existing expense date; changing only the lookup date cannot repair a wrong reporting quarter.
2. **One initial snapshot, not one legal rule for all taxes.** For the supported single-base case, store `currency`,
   `original_amount` (pre-tax base), `exchange_rate` (USD per EUR), `exchange_rate_date` and
   `exchange_rate_source` (`ecb` or `manual`), and derive the euro `base_amount` by division, rounding once to cents
   on the backend. General accounting rules support the initial snapshot; the cited income DGT consultas do not
   directly decide the expense case. The ECB-as-IRPF-spot-rate convention remains less directly evidenced than the
   general recognition-date rule. Do not claim that IVA and IRPF dates/rates always coincide (section 2.4).
3. **Lookup and publication caveats.** Reuse the income lookup/cache: choose the observation on the requested date,
   or the latest earlier available observation when none exists; display the returned date and allow manual override.
   Prior-working-day fallback is the product reading of "latest published", **not** a directly verified AEAT/DGT
   weekend rule. ECB-REF, re-read 2026-12-04, still says publication is usually around 16:00 CET, excluding TARGET
   closing days. A same-date observation fetched after publication does not prove that rate was published at an
   earlier intraday devengo. Date-only storage/lookup cannot settle that question; neither automatic fallback nor a
   manual source label attests legal correctness.
4. **Saved means saved.** Save performs local decimal conversion, never a rate fetch; later lookups/cache updates do
   not revalue records or reports. Stored USD edits retain their rate when only the expense date changes.
   Provenance/date-only API edits do not revalue; a user must deliberately correct the numeric rate if needed.
   Copies keep the currency and original base but look up a fresh rate for the new date rather than reusing the old
   snapshot. Euro report/book amounts remain the downstream contract.
   **Libro registro is a euro-only round trip:** exports have no currency/provenance columns. Importing into a
   fresh entity creates EUR expenses and cannot reconstruct USD amounts/rates/dates/sources. Re-importing over an
   existing USD expense matches the euro fields and skips it without overwriting its saved snapshot.
5. **Retain the tax and document boundaries.** Currency does not choose IVA treatment or provider country. Foreign
   taxes, tax recovery and supplier euro-cuota overrides are not handled; the base is pre-tax, not the total paid.
   Do not present a foreign-tax exclusion as "never deductible for IRPF" (section 2.4). The existing reverse-charge
   self-assessment gap is unchanged. The issued-invoice euro-cuota rule in section 1.1 remains relevant to income
   PDFs; this expense change does not generate provider invoice PDFs.
6. **Later obligations remain later scope, not legally optional.** PGC NRV 11.ª 1.2.1 requires monetary-item
   closing/settlement FX differences; this slice records only initial valuation. Payments, spreads, advances,
   cash-regime conversion, revaluation and service cases requiring multiple rates/allocations need separate work
   or review. No blanket "FX can never affect IVA" claim is established by this research (section 1.2).
7. **Keep visible limits and provenance.** Attribute lookup data to the ECB and retain its informational-use caveat.
   Manual input is a user-provided choice, not server verification. Physical goods/customs, foreign-tax accounting,
   bank-account currencies, contact defaults, credit notes and additional currencies remain outside this change;
   the PLN/GBP API observations above do not mean the app supports them.
