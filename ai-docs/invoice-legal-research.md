# Invoice legal wording research (factura completa for one-line B2B services, IVA and IRPF mentions)

Scope: an autónomo in IVA régimen general and IRPF estimación directa simplificada, established in Spain, who
issues full invoices (factura completa, one line, English labels) for services to businesses in Spain, in other EU
member states and outside the EU (example: the United Kingdom since Brexit). Out of scope: simplified invoices
beyond a pointer, goods (intra-EU deliveries, exports), special regimes (criterio de caja, agencias de viajes, bienes
usados), IGIC, rectifying-invoice mechanics beyond what limits manual edits, Modelo 303/349 mechanics (see
`modelo-349-research.md`).

Researched 2026-11-12 from primary sources only (BOE consolidated texts read in full for the articles cited,
EUR-Lex, AEAT sede pages). **VERIFIED** means I read the primary text of the provision. Where a provision is
verified but its application to a case is my inference, that is said. Statements no primary source read confirms are
marked **UNVERIFIED** and listed again at the end. No secondary source (blogs, gestoría sites, forums) was used.

## Sources used

| Short name | What it is | URL |
| --- | --- | --- |
| RFACT | Real Decreto 1619/2012, Reglamento de facturación, BOE consolidated (last update shown 31/03/2026). Arts. 2, 3, 4, 6, 7, 8 bis, 9, 11, 12, 14, 15, 26 read | https://www.boe.es/buscar/act.php?id=BOE-A-2012-14696 |
| LIVA | Ley 37/1992 del IVA, BOE consolidated (07/10/2026). Arts. 4, 20, 21, 25, 69, 70, 79.Once, 84, 164 read | https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740 |
| LIRPF | Ley 35/2006 del IRPF, BOE consolidated (11/11/2026). Art. 101.5 read | https://www.boe.es/buscar/act.php?id=BOE-A-2006-20764 |
| RIRPF | Real Decreto 439/2007, Reglamento del IRPF, BOE consolidated (07/10/2026). Arts. 75, 76, 78, 95, 108, 114.3 read | https://www.boe.es/buscar/act.php?id=BOE-A-2007-6820 |
| IAE | Real Decreto Legislativo 1175/1990, Tarifas del IAE, BOE consolidated. Only the section/group headings for informática read | https://www.boe.es/buscar/act.php?id=BOE-A-1990-23930 |
| DIR | Directive 2006/112/EC, EUR-Lex consolidated text 01.01.2025 (EN). Arts. 44, 196, 219a, 222, 226 read | https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02006L0112-20250101 |
| REG-282 | Council Implementing Regulation (EU) No 282/2011, original OJ L 77 text (not the consolidated one). Arts. 17-22 read | https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32011R0282 |
| RD-1007 | Real Decreto 1007/2023, Reglamento de sistemas informáticos de facturación (Verifactu), BOE consolidated (03/12/2025). Arts. 1, 3, 4, 8, 10, 11 and DF 4.ª read | https://www.boe.es/buscar/act.php?id=BOE-A-2023-24840 |
| RD-238 | Real Decreto 238/2026, factura electrónica obligatoria entre empresarios y profesionales (BOE 31/03/2026). Arts. 3, 4 and DF 4.ª read | https://www.boe.es/buscar/act.php?id=BOE-A-2026-7295 |
| AEAT-FACT | AEAT sede, Facturación IVA: [contenido](https://sede.agenciatributaria.gob.es/Sede/iva/facturacion-registro/facturacion-iva/contenido-facturas.html), [obligación de facturar](https://sede.agenciatributaria.gob.es/Sede/iva/facturacion-registro/facturacion-iva/obligacion-facturar.html), [numeración](https://sede.agenciatributaria.gob.es/Sede/iva/facturacion-registro/facturacion-iva.html) (all "Página actualizada: 13/octubre/2026") | https://sede.agenciatributaria.gob.es/Sede/iva/facturacion-registro/facturacion-iva.html |
| AEAT-SERV | AEAT sede, IVA "Prestaciones de servicios" (rules of localisation, "no sujeta") | https://sede.agenciatributaria.gob.es/Sede/iva/iva-operaciones-comercio-exterior/prestaciones-servicios.html |
| AEAT-LRFE | AEAT sede, preguntas frecuentes, libro registro de facturas expedidas (how to book reverse charge and non-subject services; updated 13/10/2026) | https://sede.agenciatributaria.gob.es/Sede/iva/facturacion-registro/preguntas-frecuentes/libro-registro-facturas-expedidas-iva-irpf.html |
| AEAT-RET | AEAT Manual de actividades económicas, cap. 7.1 "Cuadro. Relación de tipos de retención" (updated 30/04/2026) | https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/folleto-actividades-economicas/7-otras-obligaciones-fiscales-retenciones/7_1-cuadro-relacion-tipos-retencion-porcentaje.html |
| AEAT-SPFE | AEAT news 07/10/2026, Orden HAC/1028/2026 (start of the e-invoicing deadlines) | https://sede.agenciatributaria.gob.es/Sede/todas-noticias/2026/octubre/7/solucion-publica-facturacion-electronica.html |

Not read: Orden HAC/1177/2024 (technical specification of the Verifactu records, QR format), the Directive text after
the 01.01.2025 consolidation (for example ViDA amendments), the consolidated Reg. 282/2011, DGT consultas (petete is
script-rendered), TEAC and case law, the AEAT Modelo 303 form instructions, LIRPF art. 12 (period = calendar year).
The sample invoice and template workbook in `ai-docs/invoice-examples/` were read only for wording (below).

Current template wording (from the examples; names and ids omitted): a one-line invoice with "IVA, 0%" and the
footer "Operación intracomunitaria exenta de IVA según artículo 21 Ley 37/1992 del IVA y Reglamento UE 282/2011 –
inversión del sujeto pasivo (reverse charge)" used for a UK client, and a retention line "7 % de retención en el
primer año de actividad y en los dos siguientes."

---

## 1. Mandatory content of a factura completa; numbering

**Answer.** RFACT art. 6.1 lists the elements (VERIFIED, quoted in short). For a one-line service invoice:

| Art. 6.1 | Element | Notes for the generator |
| --- | --- | --- |
| a) | "Número y, en su caso, serie. La numeración de las facturas dentro de cada serie será correlativa." | see numbering below |
| b) | Fecha de expedición | |
| c) | "Nombre y apellidos, razón o denominación social completa, tanto del obligado a expedir factura como del destinatario" | both parties |
| d) | Issuer NIF "atribuido por la Administración tributaria española o, en su caso, por la de otro Estado miembro" | for intra-EU services AEAT-ROI says the NIF-IVA (ES prefix) is required, see `modelo-349-research.md` §5. Customer NIF is **mandatory** (d, 2.º) "Que se trate de una operación cuyo destinatario sea el sujeto pasivo del Impuesto correspondiente a aquélla" and (d, 3.º) for operations localised in Spain when the issuer is established there, i.e. every domestic invoice |
| e) | "Domicilio, tanto del obligado a expedir factura como del destinatario" | both parties |
| f) | Description with "todos los datos necesarios para la determinación de la base imponible ... incluyendo el precio unitario sin Impuesto ... así como cualquier descuento o rebaja que no esté incluido en dicho precio unitario" | a free-text one-liner such as "services under contract" is thin; period and unit price are what the text asks for (adequacy of vague descriptions: UNVERIFIED) |
| g) | "El tipo impositivo o tipos impositivos, en su caso, aplicados" | not applicable to non-subject operations ("en su caso") |
| h) | "La cuota tributaria que, en su caso, se repercuta, que deberá consignarse por separado" | |
| i) | Operation date "siempre que se trate de una fecha distinta a la de expedición" | monthly services invoiced later: state the service date or period |
| j) | Exempt operation: reference to the Directive, to the LIVA "o indicación de que la operación está exenta" | exempt only (section 3d) |
| m) | "En el caso de que el sujeto pasivo del Impuesto sea el adquirente o el destinatario de la operación, la mención «inversión del sujeto pasivo»" | section 3a, 3e |
| k, l, n, o, p) | new transport means, "facturación por el destinatario", travel agencies, used goods, "régimen especial del criterio de caja" | not relevant |

Art. 6.2: when one invoice mixes exempt and non-exempt, reverse-charge and other, or different-rate operations, the
base of each must be shown separately. Art. 6.5 adds a QR and the phrase "VERI*FACTU" for invoices issued with
software that falls under RD-1007 (section 5).

**Numbering.**
- RFACT art. 6.1.a (above): number "y, en su caso, serie", **correlative within each series**. Separate series are
  allowed "cuando existan razones que lo justifiquen" and are **mandatory** for, among others, "Las rectificativas"
  (6.1.a.2.º) and for the domestic reverse-charge deliveries of art. 84.Uno.2.º.g) LIVA (6.1.a.4.º).
- DIR art. 226(2): "a sequential number, based on one or more series, which uniquely identifies the invoice".
- AEAT-FACT numbering recommendation (a recommendation, not a rule): character set "0123456789ABCDEFEGHJKLMNPQRSTUVXYZ"
  (as printed), no lower case, at most one blank, special characters only "-", "_", "/", "."; if there is a series
  it goes first, then a blank, then the number; no leading blank.
- Restart each year: neither RFACT nor the Directive text says so either way. A year-bearing series (e.g. `2026-001`)
  or number keeps every identifier unique and each series correlative, which is the safe reading. Restart without a
  year in the identifier: **UNVERIFIED**.
- Gaps: no text read states "no gaps" in those words; "correlativa" and "uniquely identifies" imply none. RD-1007
  art. 8.2.a does not allow deleting or altering a generated invoice record: "Cualquier necesidad de corrección o
  anulación de los datos registrados deberá ser realizada mediante al menos un registro de facturación adicional
  posterior". Art. 11: a "registro de anulación" is for an invoice "emitido erróneamente". Whether a number may be
  reused after annulment: **UNVERIFIED**.
- Manual edits of an issued invoice: art. 14.1 "sólo podrán expedir un original de cada factura" (copies must say
  «duplicado», art. 14.4) and art. 15.1 requires a **factura rectificativa** (own series, identifying the invoice
  rectified, art. 15.4-5) whenever "la factura original no cumpla alguno de los requisitos" of art. 6. So an issued
  invoice is not edited in place; it is rectified or annulled.

**Source(s).** RFACT arts. 6, 14, 15; DIR art. 226; AEAT-FACT; RD-1007 arts. 8, 11.

## 2. Language and currency

**Answer.** An invoice may be issued in English (VERIFIED). RFACT art. 12.2: "Las facturas podrán expedirse en
cualquier lengua. No obstante, la Administración tributaria, cuando lo considere necesario ... podrá exigir una
traducción al castellano, o a otra lengua oficial en España, de las facturas expedidas en una lengua no oficial que
correspondan a operaciones efectuadas en el territorio de aplicación del Impuesto sobre el Valor Añadido, así como de
las recibidas por los empresarios ... establecidos en dicho territorio." LIVA art. 164.Cuatro says the same.
Read literally the translation power covers invoices for operations performed in Spain and invoices *received*, not
outgoing invoices for services localised abroad; I would not rely on that, and a Spanish legal sentence on an English
invoice (as in the suggested sentences) removes the point. The mandatory mention of art. 6.1.m is written in Spanish
(«inversión del sujeto pasivo»); the Directive's English form is "Reverse charge" (art. 226(11a)). Whether the English
phrase alone satisfies RFACT 6.1.m: **UNVERIFIED**, so print both.

Currency: RFACT art. 12.1 "Los importes que figuran en las facturas podrán expresarse en cualquier moneda, a
condición de que el importe del Impuesto que, en su caso, se repercuta se exprese en euros", at the exchange rate of
LIVA art. 79.Once ("el tipo de cambio vendedor, fijado por el Banco de España, que esté vigente en el momento del
devengo"). For a EUR-only invoice nothing else is needed. Under RD-1007 art. 10.2 any non-euro invoice must be
converted to euros in the billing record.

**Source(s).** RFACT art. 12; LIVA arts. 164.Cuatro, 79.Once; RD-1007 art. 10.2.

## 3. Wording for non-taxable and exempt outputs (issuer established in Spain)

Which rules govern the invoice: for a Spanish supplier, DIR art. 219a(2)(a) points to the supplier's own state when the
supply is deemed made in another member state and the customer is liable for the VAT, or is deemed made outside the
Community. RFACT art. 2.3.b).b') matches: a supplier established in Spain whose service is "sujeta en otro Estado
miembro" with the customer liable, or "se entienda realizada fuera de la Comunidad", must issue the invoice under the
Spanish Reglamento. So art. 6 RFACT applies to cases (a) and (b) (VERIFIED).

### 3a. Services to a business established in another EU member state

**Answer.** Place of supply is the customer's establishment, so the service is **not subject to Spanish IVA**
(not exempt), and the recipient accounts for the VAT in its own state (reverse charge). VERIFIED texts:
- LIVA art. 69.Uno.1.º localises in Spain the services whose recipient is a business "y radique en el citado
  territorio la sede de su actividad económica, o tenga en el mismo un establecimiento permanente"; any other
  recipient establishment is outside the Spanish territory. LIVA art. 4.Uno taxes services "realizadas en el ámbito
  espacial del impuesto". There is no sentence in the LIVA saying "services to foreign businesses are no sujetas"; it
  follows from those two articles, and AEAT says it: "Si un empresario establecido en el territorio de aplicación del
  IVA español (TAI) presta un servicio a un empresario establecido en otro país, la operación está no sujeta al IVA
  español ... En caso de que el cliente sea un empresario de otro Estado miembro, se trata de una prestación de
  servicios intracomunitaria que se informará en el modelo 349" (AEAT-SERV).
- DIR art. 44: "The place of supply of services to a taxable person acting as such shall be the place where that person
  has established his business." DIR art. 196: "VAT shall be payable by any taxable person ... to whom the services
  referred to in Article 44 are supplied, if the services are supplied by a taxable person not established within the
  territory of the Member State."
- Invoice content: RFACT 6.1.m "inversión del sujeto pasivo" when the customer is the taxpayer; RFACT 6.1.d.2.º the
  customer's NIF is mandatory in that case; DIR art. 226(4) (customer VAT id) and 226(11a) "where the customer is
  liable for the payment of the VAT, the mention 'Reverse charge'". RFACT art. 6.1.j (exempt) does **not** apply: the
  operation is not exempt. No RFACT letter requires a "no sujeta" mention as such.
- Booking (AEAT-LRFE): for EU business customers with a NIF-IVA the supplier books the invoice with "calificación
  ... N2 Importe no sujetas por reglas de localización", the customer identified by type 02 "NIF-IVA". The invoice
  record under RD-1007 art. 10.1.n must carry "la causa de la no sujeción", so the app should store a structured
  cause even if the printed sentence is short.
- Customer status: the supplier may treat an EU customer as a business if it communicated a VAT number and the supplier
  obtained "confirmation of the validity" through the Reg. 904/2010 mechanism (REG-282 art. 18(1)(a), i.e. VIES).

**Application is partly inference.** The text says "inversión del sujeto pasivo" where "el sujeto pasivo del Impuesto
sea el adquirente". For a service localised in another member state that taxpayer is determined by the destination
state (DIR art. 196); RFACT art. 2.3.b).b').a'') itself speaks of operations "sujeta en otro Estado miembro" where "el
sujeto pasivo del Impuesto sea el destinatario". I found no AEAT page that says outright that this mention must be
printed on non-subject intra-EU service invoices, but RFACT 6.1.m, DIR 226(11a) and the AEAT content page ("mención ...
inversión del sujeto pasivo") point that way, and it is harmless. Confidence: legal basis VERIFIED, necessity of the
mention for this case **UNVERIFIED**.

**Suggested sentence.** EN: "Reverse charge. VAT not charged: services supplied to a business established in another
EU Member State; place of supply is the customer's establishment (art. 69.Uno.1.º Ley 37/1992; art. 44 Directive
2006/112/EC). The recipient is liable for the VAT (art. 196 Directive 2006/112/EC). Customer VAT no.: [XX...]."
ES: "Inversión del sujeto pasivo. Operación no sujeta al IVA español por reglas de localización (art. 69.Uno.1.º Ley
37/1992); el destinatario, empresario establecido en otro Estado miembro, es el sujeto pasivo del impuesto (arts. 44 y
196 Directiva 2006/112/CE). NIF-IVA del destinatario: [XX...]."
Show "IVA no aplicable / VAT not applicable" or nothing in the tax column rather than "IVA 0%" (section 5).
Caveat: art. 70 LIVA special rules (immovable property, transport, events, catering, etc.) override art. 69 for some
services; the sentence is for general B2B services only.

### 3b. Services to a business established outside the EU (UK)

**Answer.** Same localisation rule: LIVA art. 69.Uno.1.º only attracts Spanish IVA when the business recipient is
established in Spain; DIR art. 44 places the supply where the customer is established, wherever that is. The service
is **not subject to Spanish IVA** (VERIFIED, same inference as 3a; AEAT-SERV: "presta un servicio a un empresario
establecido en otro país, la operación está no sujeta al IVA español"). Exceptions that would put it back in Spain: LIVA art. 70.Uno special
rules, and art. 70.Dos (effective use or enjoyment in Spain) which by its own text covers only services "enunciados en
el apartado dos del artículo 69" to a recipient who is **not** a business, so it does not touch B2B services (VERIFIED
text).
- Mention required? RFACT art. 6 has no letter that requires a mention for a non-subject operation, and DIR art. 226
(which also uses "taxable person" and member-state concepts) does not govern an operation outside the Community
(art. 219a(2)(a)(ii) hands the invoice to Spanish rules). So no specific sentence is mandatory; a short statement of
non-subjection and its basis is advisable for audit support and because RD-1007 art. 10.1.n requires the cause of
non-subjection in the record (VERIFIED texts, advisability is my judgement).
- Is «inversión del sujeto pasivo» wrong? Not "wrong" in law, but unsupported: RFACT 6.1.m applies when "el sujeto
  pasivo del Impuesto sea el adquirente"; for a UK customer no Spanish or EU rule makes the customer the taxpayer
  (DIR art. 196 requires services "within the territory of the Member State"). Whether the UK customer must self-account
  under UK law is a UK question I did not research. Recommendation: do **not** print the Spanish mention for non-EU
  customers; confidence: that no Spanish text requires it VERIFIED, that printing it is harmful **UNVERIFIED**.
- Customer status: REG-282 art. 18(3): for a customer outside the Community the supplier may treat it as a business
  with a tax-authority certificate or "the VAT number, or a similar number attributed to the customer by the country of
  establishment ... or any other proof", plus "a reasonable level of verification". RFACT does not make the customer
  tax id mandatory here, but keep it as evidence. Reg. 282/2011 is the source for this evidence rule, nothing else.
- UK specifics: the UK is a third country for VAT since 1.1.2021 and never key S in the 349
  (`modelo-349-research.md` §2).

**Suggested sentence.** EN: "Not subject to Spanish VAT: services supplied to a business established outside the
European Union; place of supply outside the Spanish VAT territory (arts. 4 and 69.Uno.1.º Ley 37/1992)."
ES: "Operación no sujeta al IVA español por reglas de localización: destinatario empresario establecido fuera de la
Comunidad (arts. 4 y 69.Uno.1.º Ley 37/1992)."

### 3c. Does art. 21 LIVA support "operación intracomunitaria exenta ... art. 21 ... inversión del sujeto pasivo"?

**Finding: no, for neither (a) nor (b). Confidence high on the text, medium-high on the conclusion that the template
sentence is wrong as a whole.**
- LIVA art. 21 is titled "Exenciones en las exportaciones de bienes". It exempts: 1.º and 2.º "entregas de bienes
  expedidos o transportados fuera de la Comunidad" (by the seller or by a non-established buyer), the traveller and
  duty-free supplies (A, B), 3.º "prestaciones de servicios que consistan en trabajos realizados sobre bienes muebles
  adquiridos o importados para ser objeto de dichos trabajos ... y, seguidamente, expedidos o transportados fuera de la
  Comunidad", 4.º supplies to humanitarian bodies that export, 5.º "prestaciones de servicios ... cuando estén
  directamente relacionadas con las exportaciones de bienes fuera del territorio de la Comunidad", 6.º intermediaries in
  those operations, 7.º exports by a third-party exporter. So art. 21 does reach a few **services**, but only work on
  goods that are then exported and services directly tied to exports of goods. A generic consulting, software or other
  service to a business is none of them (VERIFIED text).
- It is not an "intra-community" provision at all: the exemption for deliveries of goods to another member state is
  art. 25 ("Exenciones en las entregas de bienes destinados a otro Estado miembro", conditioned on the customer's VAT
  number and the 349). Services supplied to an EU business are not exempt but not subject (3a).
- "Exenta" plus "inversión del sujeto pasivo" contradict each other in kind: the reverse-charge mention (6.1.m) belongs to
  subject operations whose taxpayer is the recipient; an exempt operation uses 6.1.j. Booking differs too: exempt goes
  with E keys, non-subject by localisation with N2 (AEAT-LRFE).
- "Reglamento UE 282/2011" is the Council Implementing Regulation on the VAT Directive. Its arts. 17-22 (read) concern the
  customer's status and location for place-of-supply purposes; it contains no exemption and no invoice mention. It can
  support evidence of business status, not an "exenta" label.
- For (b) the UK sentence is wrong twice over: art. 21 is not the provision, and "intracomunitaria" is false for a UK
  customer. For (a) it names the wrong article, the wrong qualification (exempt instead of not subject) and omits the
  real basis (art. 69.Uno.1.º).
- Residual risk: a service genuinely linked to the export of goods outside the Community (art. 21.3.º/5.º) would cite art.
  21, but that is not the generic freelance case. What AEAT does with a wrong legal reference on an otherwise valid
  non-subject invoice (rectificativa under art. 15.1, a penalty, or nothing): **UNVERIFIED**.

### 3d. Exempt operations (art. 20 LIVA)

**Answer.** A reference is required, but a generic one is allowed by the text. RFACT art. 6.1.j: "En el supuesto de que
la operación ... esté exenta del Impuesto, una referencia a las disposiciones correspondientes de la Directiva
2006/112/CE ... o a los preceptos correspondientes de la Ley del Impuesto o indicación de que la operación está
exenta." DIR art. 226(11) is equivalent ("or any other reference indicating that the supply ... is exempt"). So the bare
sentence "Operación exenta de IVA" meets the letter of 6.1.j; the specific number (art. 20.Uno.x.º) is better practice
and is what the invoice record can store as the cause (RD-1007 art. 10.1.m: "indicación de que está exenta o de la causa
de exención"). Because art. 20.Uno has dozens of distinct exemptions (RFACT cites up to 20.Uno.28.º) with different consequences (deduction rights,
whether an invoice is even compulsory: RFACT art. 3.1.a lists 20.Uno.2.º, 3.º, 4.º, 5.º, 15.º, 20.º, 22.º, 24.º, 25.º,
28.º as invoice-obligatory, but art. 2.2.a requires an invoice anyway when the customer is a business), the app should ask
for the exemption number and offer the generic text only as a fallback. Do not use art. 21 or 25 for services. Mixed
exempt/taxable lines need separate bases (art. 6.2.a).
Sentence: EN "VAT-exempt transaction (art. 20.Uno.[n.º] Ley 37/1992)." ES "Operación exenta de IVA (art. 20.Uno.[n.º] Ley
37/1992)."

### 3e. Domestic reverse charge (art. 84.Uno.2.º LIVA)

**Answer.** Mostly not relevant to a freelancer's services (VERIFIED text). Art. 84.Uno.2.º.a) (recipient liable when the
supplier is not established in Spain) is the case where the freelancer is the **recipient**, not the issuer. The cases that
apply between Spanish-established parties are 2.º.b) gold, c) scrap and waste, d) emission allowances, e) certain
property deliveries (insolvency, waived exemption, mortgage enforcement), f) construction and urbanisation works and
the personnel assignment for them, "consecuencia de contratos directamente formalizados entre el promotor y el
contratista" (and subcontractors), g) silver/platinum/palladium and mobile phones, consoles, laptops and tablets above
the stated thresholds. A freelancer selling services outside those lists never uses it. If it does apply: write
«inversión del sujeto pasivo» (RFACT 6.1.m), show the customer's NIF (6.1.d.2.º), show no cuota, and use a special
series for the g) deliveries (art. 84.Uno.2.º.g) last paragraph and RFACT 6.1.a.4.º). AEAT-LRFE books domestic cases with
"S2". Sentence: EN "Reverse charge: VAT payable by the recipient (art. 84.Uno.2.º.[letter] Ley 37/1992)." ES "Inversión
del sujeto pasivo (art. 84.Uno.2.º.[letra] Ley 37/1992)." Do not offer it as a generic default.

## 4. IRPF withholding (retención) on invoices to Spanish clients

**Answer.**
- The payer withholds, the issuer shows it. Payers obliged (RIRPF art. 76.1): "Las personas jurídicas y demás
  entidades" (a), "Los contribuyentes que ejerzan actividades económicas, cuando satisfagan rentas en el ejercicio de sus
  actividades" (b), and non-residents "que operen en él mediante establecimiento permanente" (c). A foreign client
  with no permanent establishment in Spain is in none of those groups (art. 76.1.d covers non-residents without a PE only
  for work income and certain deductible items), so no retención on its invoices (VERIFIED text; the conclusion that d)
  never reaches a service invoice is my reading).
- Which income: art. 75.1.c "Los rendimientos de actividades profesionales" (and agricultural, forestal, and
  estimación-objetiva business income). Art. 75.2.b also makes subject to retention, "independientemente de su
  calificación", income from "la prestación de asistencia técnica" (how far that reaches software or consulting:
  **UNVERIFIED**). Whether the freelancer's own activity is "profesional" or "empresarial" depends on the IAE heading it is
  registered under: art. 95.2.a RIRPF counts activities of Secciones Segunda and Tercera as professional. In the IAE
  tariffs "Grupo 845. Explotación electrónica por cuenta de terceros" (data processing and programming services) sits in
  Sección Primera (empresarial), while "Agrupación 76. Profesionales de la Informática" (grupos 761-764, incl. "763.
  Programadores y Analistas de Informática") sits in Sección Segunda (professional). So two freelancers doing similar work
  can have different retention duty. Which heading applies is a census fact the app does not know: ask the gestor.
- Rate (RIRPF art. 95.1, LIRPF art. 101.5.a; AEAT-RET): "se aplicará el tipo de retención del 15 por ciento sobre los
  ingresos íntegros satisfechos". Reduced 7 %: "en el caso de contribuyentes que inicien el ejercicio de actividades
  profesionales, el tipo de retención será del 7 por ciento en el período impositivo de inicio de actividades y en los dos
  siguientes, siempre y cuando no hubieran ejercido actividad profesional alguna en el año anterior a la fecha de inicio de
  las actividades". So it is the start period plus the two following tax periods (a tax-period count, not 36 months; that
  the period is the calendar year rests on LIRPF art. 12, not read), and it is lost if a professional activity was carried on
  in the prior year.
- The 7 % needs a communication: "los contribuyentes deberán comunicar al pagador de los rendimientos la concurrencia de
  dicha circunstancia, quedando obligado el pagador a conservar la comunicación debidamente firmada." A sentence on the
  invoice is not that communication; the signed notice is a separate document (the app may generate one, not covered here).
- Other 7 % cases (art. 95.1 last paragraph, e.g. municipal collectors, certain artists under the 15,000 EUR/75 % tests)
  and the 60 % reduction for Ceuta/Melilla are not modelled.
- Required wording? None. RFACT art. 6 has no retention element. RIRPF art. 108.4 says payers must tell the payee the
  retention and percentage "salvo en rendimientos de actividades económicas", and the only text read that obliges an invoice
  to state the rate is art. 114.3 (special regime for impatriates), not applicable here. So a retention line is a business
  practice. If the app prints a legal sentence, cite the rule rather than paraphrase: EN "Withholding of 7 % personal income
  tax (IRPF) applied: new professional activity, art. 95.1 Reglamento del IRPF (RD 439/2007)." ES "Retención IRPF del 7 %:
  inicio de actividad profesional (art. 95.1 Reglamento del IRPF, RD 439/2007; art. 101.5 Ley 35/2006)." The current template
  sentence is a paraphrase without a citation; it is accurate as a description of the window but omits the prior-year condition.
- Base: art. 95.1 says "ingresos íntegros satisfechos". Whether IVA is excluded from that base is not stated in any
  primary text I read (**UNVERIFIED**; the common practice of computing on the base without IVA comes from doctrine I did not read).
- Do not apply retención to non-subject EU/non-EU invoices or to any client without Spanish payer status (above).

**Source(s).** RIRPF arts. 75, 76, 95, 108.4, 114.3; LIRPF art. 101.5; AEAT-RET (row "Profesionales de nuevo inicio (año
de inicio y los dos siguientes (art. 101.5 a) LIRPF y 95.1 RIRPF)", 7 %); IAE headings.

## 5. What an invoice must not do, and software-level obligations

- **Do not label a non-subject operation "exenta"** (RFACT 6.1.j is for exempt operations; booking keys differ, section 3c).
- **Do not show "IVA 0%" for non-subject or reverse-charge operations.** A 0 % rate describes a *taxable* operation at a
  zero rate (AEAT-LRFE books those as "operaciones sujetas y no exentas en las que se aplique el tipo cero", an exceptional
  case); 6.1.g and 6.1.h say rate and cuota apply only "en su caso". Inference: show "IVA no aplicable" or the legal sentence
  instead of a rate. Whether AEAT objects to a zero line next to the correct legal sentence: **UNVERIFIED**.
- **Never edit an issued invoice or reuse its number**; rectify (RFACT art. 15) or annul (RD-1007 art. 11). A defective
  mention (missing 6.1.m on a reverse-charge invoice, for example) is a "requisito" failure that art. 15.1 answers with a
  rectifying invoice.
- **Deadline**: for a business recipient, issue "antes del día 16 del mes siguiente a aquél en que se haya producido el
  devengo" (RFACT art. 11.1; DIR art. 222 for art. 196 services: by the 15th). The operation date (6.1.i) must be shown if
  different from the issue date.
- **One original**: only one original per invoice; copies read «duplicado» (art. 14).
- **Rounding**: no rule on rounding of cuotas or totals found in RFACT, LIVA or RIVA (the only hit is prorrata
  rounding). Practical rule: show base and cuota at 2 decimals, compute the cuota on the base per rate, and do not let the
  total drift from the sum of displayed parts. Adequacy of any specific rounding method: **UNVERIFIED**.
- **Electronic invoice becomes mandatory** for B2B invoices to recipients with their seat or a PE in Spain (RFACT art. 8
  bis, RD-238 art. 3); simplified invoices are excepted (art. 4). The deadline clock started when Orden HAC/1028/2026 took
  effect on 06/10/2026; AEAT-SPFE: 12 months (06/10/2027) for businesses above EUR 8 million, **24 months (06/10/2028) for
  the rest**, 36 months for payment-status reporting by individuals. After that date a PDF alone does not meet the duty for
  Spanish business clients (VERIFIED, dates from AEAT-SPFE and RD-238 DF 4.ª); invoices to foreign customers are outside art. 8 bis.
- **Billing-software rules (Verifactu)**: RD-1007 art. 1.2 defines a "sistema informático de facturación" as the hardware
  and software used to admit, keep or process invoicing information, and art. 3.1.b applies to IRPF taxpayers with economic
  activity who use one. DF 4.ª (as amended by RDL 15/2025): IS taxpayers by 1 January 2027, "el resto" (including
  IRPF activity) "antes del 1 de julio de 2027". It requires an invoice record per invoice (art. 9), content incl. cause of
  non-subjection or exemption (art. 10.1.m-n), unalterable records (art. 8.2.a) and, per RFACT art. 6.5, a QR code and the
  phrase "VERI*FACTU" only when the system sends all records to AEAT. Whether a single-user tool counts as a system the
  Reglamento covers (art. 7 allows a compliant system or AEAT's own application) and the QR/record formats (Orden
  HAC/1177/2024, not read): **UNVERIFIED**. Plan the data model now: structured non-subject/exempt cause, annulment records,
  no hard delete.

---

## Suggested sentences

All EN/ES pairs are for a full invoice from a Spanish-established supplier. "[...]" is filled by the app.

| Operation type | Suggested English sentence | Spanish equivalent | Supporting provisions | Confidence | Ask a gestor |
| --- | --- | --- | --- | --- | --- |
| Taxable (21 %, 10 %, 4 %) | none required; show base, rate, cuota separately | none | RFACT 6.1.f-h | VERIFIED | none |
| Exempt (art. 20) | "VAT-exempt transaction (art. 20.Uno.[n.º] Ley 37/1992)." Fallback: "VAT-exempt transaction." | "Operación exenta de IVA (art. 20.Uno.[n.º] Ley 37/1992)." Fallback: "Operación exenta de IVA." | RFACT 6.1.j; DIR 226(11); RD-1007 10.1.m | VERIFIED (provision and fallback); exemption number chosen by user | which exemption number applies and its effect on deduction |
| Non-subject, business in another EU state | "Reverse charge. VAT not charged: services to a business established in another EU Member State; place of supply is the customer's establishment (art. 69.Uno.1.º Ley 37/1992; art. 44 Directive 2006/112/EC). The recipient is liable for the VAT (art. 196 Directive 2006/112/EC). Customer VAT no.: [...]" | "Inversión del sujeto pasivo. Operación no sujeta al IVA español por reglas de localización (art. 69.Uno.1.º Ley 37/1992); el destinatario, empresario establecido en otro Estado miembro, es el sujeto pasivo (arts. 44 y 196 Directiva 2006/112/CE). NIF-IVA del destinatario: [...]" | LIVA 4.Uno, 69.Uno.1.º; DIR 44, 196, 226(4), 226(11a); RFACT 6.1.d.2.º, 6.1.m, 2.3.b; AEAT-SERV; AEAT-LRFE (N2); REG-282 art. 18 | Provisions VERIFIED; that the mention must be printed for non-subject services UNVERIFIED | print "inversión del sujeto pasivo" or not; VIES check kept as evidence; ROI/NIF-IVA in place |
| Non-subject, business outside the EU (UK) | "Not subject to Spanish VAT: services supplied to a business established outside the European Union; place of supply outside the Spanish VAT territory (arts. 4 and 69.Uno.1.º Ley 37/1992)." | "Operación no sujeta al IVA español por reglas de localización: destinatario empresario establecido fuera de la Comunidad (arts. 4 y 69.Uno.1.º Ley 37/1992)." | LIVA 4.Uno, 69.Uno.1.º, 70; DIR 44; RFACT 2.3.b).b'.b''; AEAT-SERV; REG-282 art. 18(3) | Provisions VERIFIED; no mandatory wording exists; omission of the reverse-charge mention is my recommendation | whether any art. 70 case or UK-side rule changes this; evidence of business status for the customer |
| Domestic reverse charge | "Reverse charge: VAT payable by the recipient (art. 84.Uno.2.º.[letter] Ley 37/1992)." | "Inversión del sujeto pasivo (art. 84.Uno.2.º.[letra] Ley 37/1992)." | LIVA 84.Uno.2.º; RFACT 6.1.a.4.º, 6.1.d.2.º, 6.1.m; AEAT-LRFE (S2) | VERIFIED; only for the listed art. 84 cases | whether any activity of the autónomo falls in art. 84.Uno.2.º |
| Retención IRPF 15 % | optional line "Withholding IRPF 15 % (art. 95.1 Reglamento del IRPF)" | "Retención IRPF 15 % (art. 95.1 Reglamento del IRPF)" | RIRPF 95.1, 76.1; LIRPF 101.5.a | VERIFIED rate; no legal duty to print | professional vs empresarial under IAE; base with or without IVA |
| Retención IRPF 7 % (new activity) | "Withholding of 7 % IRPF: new professional activity, art. 95.1 Reglamento del IRPF (RD 439/2007)." | "Retención IRPF del 7 %: inicio de actividad profesional (art. 95.1 Reglamento del IRPF, RD 439/2007; art. 101.5 Ley 35/2006)." | RIRPF 95.1; LIRPF 101.5.a; AEAT-RET | VERIFIED rate and conditions; no legal duty to print | start date, prior-year activity, signed notice to the payer |

---

## What the app can rely on

**VERIFIED (primary text read):**
- RFACT art. 6.1 element list, correlative numbering per series, mandatory separate series for rectificativas, art. 12 any language and
  currency rule, art. 14 single original, art. 15 rectification, art. 11 issue deadline.
- Services to a business established elsewhere are not localised in Spain (LIVA 69.Uno.1.º, 4.Uno; DIR 44) and AEAT calls them "no sujeta"; for EU
  customers the recipient is liable (DIR 196); AEAT books them as N2.
- LIVA art. 21 is the exemption for exports of goods and a few export-linked services; art. 25 is the intra-EU delivery of goods; neither is the basis
  for a generic service to an EU or UK business.
- Exempt operations need a reference "o indicación de que la operación está exenta" (RFACT 6.1.j).
- Retención 15 % / 7 % rules and the communication to the payer (RIRPF 95.1; LIRPF 101.5); no RFACT/RIRPF duty to print retention on the invoice.
- Mandatory B2B e-invoicing to Spanish-seated recipients, applying to the rest of businesses from 06/10/2028; Verifactu duty for IRPF activity before
  1 July 2027 (text and AEAT-SPFE).

**UNVERIFIED (do not code as fact):** see the list below.

## Unverified items

- [ ] That RFACT 6.1.m «inversión del sujeto pasivo» must be printed on a non-subject intra-EU service invoice (text and Directive point that way; no AEAT page states it).
- [ ] Whether the English words "Reverse charge" alone satisfy 6.1.m.
- [ ] Consequence of the current template sentence (art. 21, "exenta", "intracomunitaria") if already used on issued invoices: rectification, penalty, none.
- [ ] Whether printing «inversión del sujeto pasivo» on a UK invoice does harm; UK-side treatment of the recipient (not researched).
- [ ] Restarting numbering each year without a year in the identifier; reuse of an annulled number; AEAT view of gaps.
- [ ] Adequacy of a one-line generic description ("services under contract") against art. 6.1.f.
- [ ] Rounding method for cuotas and totals (no text found).
- [ ] Whether "IVA 0%" next to a correct legal sentence is flagged by AEAT.
- [ ] Whether the retención base excludes IVA; whether "asistencia técnica" (RIRPF 75.2.b) catches software or consulting income; which IAE heading
      (profesional or empresarial) the user is registered under.
- [ ] Whether the period count for the 7 % is the calendar year (LIRPF art. 12 not read).
- [ ] Whether a single-user tool is a system covered by RD-1007 art. 7 and what the QR/record formats are (Orden HAC/1177/2024 not read).
- [ ] Directive text after the 01.01.2025 consolidation and the consolidated Reg. 282/2011 (only the original 2011 text was read).
- [ ] The RFACT, LIVA and RD-1007 pages show an "última actualización" date but amendments after those dates, and DGT or TEAC criteria, were not checked.

## Open questions for a gestor

1. For a service to an EU business with a valid VIES number, is it enough to print "inversión del sujeto pasivo" plus the localisation sentence, and do you want the customer's VIES check stored per invoice?
2. For a UK business customer, do you agree with "no sujeta" by art. 69.Uno.1.º without the reverse-charge mention? What evidence of business status do you keep?
3. We already issued invoices with "operación intracomunitaria exenta ... art. 21 ... inversión del sujeto pasivo". Do they need rectification, or only a corrected template going forward?
4. Is the activity registered under a profesional or empresarial IAE heading, and does retención (15 % or 7 %) therefore apply to domestic clients? Does "asistencia técnica" matter?
5. Is the 7 % rate applicable now (start date, no professional activity in the prior year), and what form of signed notice do you want the client to receive?
6. Is the retención base without IVA, and should the invoice show the net payable?
7. Which art. 20 exemptions (if any) could ever apply to this activity, so the app can skip the exempt option or restrict it?
8. Is annual numbering `YYYY-NNN` in one series acceptable, and how should a voided number be handled (annul record plus new number)?
9. Does the Verifactu/RD-1007 duty (before 1 July 2027) cover a self-built invoicing tool, and do we need the QR and the hash chain, or is AEAT's own application the better choice?
10. For Spanish business clients, are you planning for mandatory e-invoicing by 06/10/2028, and in which format?
