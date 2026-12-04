# Proposal

## Why

The author buys services from providers in other EU countries (an accountant is the example), without Spanish IVA: the provider invoices with no IVA and the author self-assesses it (reverse charge). AEAT wants those acquisitions in Modelo 349 under operator key **I**, next to the services the author provides (key S). The app's 349 covers only key S, so a quarter with an EU purchase gives an incomplete 349, and the missing lines have to be rebuilt by hand from the gastos.

The data to place a purchase already exists: a gasto has `provider_country`, `provider_tax_id` with the same VAT-prefix rule as an income, and `operation_type = reverse_charge`. The libro registro export already treats the same population as clave 09 (acquisitions of goods and services from the EU).

## What Changes

- Modelo 349 gains key I rows. A gasto qualifies when its operation type is reverse charge, its provider country is an EU member other than Spain, and it has a provider VAT number whose prefix matches that country, the exact mirror of the income rule.
- Operators are grouped by key, country and normalised VAT number, so one counterparty that is both a client and a provider appears once under S and once under I.
- Gastos that might belong but cannot be placed (reverse charge with no provider country, an EU country with no VAT number, a prefix mismatch) are listed for review, never counted and never dropped, like incomes today.
- An operator whose summed base is zero or negative stays flagged (a credit note from the provider).
- The period of a gasto is the quarter of its `expense_date`, like every other report. This is the same stated assumption as for incomes: AEAT uses the accrual date.
- **BREAKING (API, one client)**: the report's totals become per key (`totales`), because adding purchases to the services total would be meaningless and would break the 303 consistency rule; and a review item stops being income-only (its `income_id`, `invoice_number` and `client_name` become entry-neutral fields plus the key and the source). `schema.ts` is regenerated and the one consumer, the 349 view, is updated in the same change.
- The 349 view shows a key column that already exists in the table, subtotals per key, review rows for gastos (pointing the user to Gastos or Ingresos), and the scope note now says that goods and rectifications are not included but purchases of services are.
- Modelo 303 and 390 are untouched. A consistency rule ties the key I total to the 303's reverse-charge gastos figure.
- Docs: `roadmap.md`, `AGENTS.md` (the 349 paragraph) and `ai-docs/modelo-349-research.md` (a section for key I with what is and is not verified).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tax-reports`: Modelo 349 also lists the EU providers the entity bought services from (key I), with the gasto eligibility rule, per-key grouping and totals, review list for gastos, and the consistency rule against the 303's reverse-charge gastos.
- `web-modelo-349-view`: the view shows both keys with per-key totals, review rows for incomes and gastos with their own wording, and an updated scope note.

## Impact

- Backend: `app/services/reports.py` (`_classify_349` generalised over incomes and gastos, `compute_modelo_349`), `app/schemas/report.py` (`Modelo349Operator.clave` becomes `"S" | "I"`, new per-key totals, a neutral `Modelo349ReviewItem`), tests in the 349 report test module. No model, migration or ledger endpoint change: no column is added.
- Frontend: `reports/modelo-349-view`, `ReportsData` typing, regenerated `schema.ts`, new i18n keys in both catalogues (key labels, per-key totals, gasto review wording), spec updates including the Spanish test.
- Docs as listed above.
- Out of scope: goods (keys E, A, T, M, H), rectifications of earlier periods, monthly periodicity and the EUR 50,000 threshold, a separate accrual date, the AEAT upload file, VIES validation, Modelo 347, Modelo 100, and a goods-or-services flag on a gasto (see Assumptions).

## Assumptions

- Every reverse-charge gasto from an EU provider is a **service**. The app has no goods flag, so a purchase of goods would be reported as key I when AEAT wants key A. Suited to a software autónomo (CNAE 6210); the view says goods are not covered.
- A reverse-charge gasto with provider country Spain or outside the EU is not on the 349 and is not flagged (domestic reverse charge and non-EU purchases are not intra-EU operations). One with no country is flagged, like a non-subject income with no country.

## Unverified against AEAT

`ai-docs/modelo-349-research.md` scoped key I out, so none of this has been read in the primary sources yet. The first task is to research it, and the specs and the view say "draft" until it is done:

- The conditions for key I in the Reglamento del IVA (art. 79 and 80), the mirror of the four conditions the research confirmed for key S.
- Whether a service **exempt in Spain** is excluded from key I (it should be, and the app stores it as `exempt`, not as reverse charge, so it never reaches the report), and which services under art. 70 LIVA are not key I.
- Whether the quarter follows the invoice date, the accrual date or the date the invoice is received, for a purchase (for S it is the accrual date).
- Whether a provider that is a business without a VAT number can be reported at all.
- How a provider credit note in the same quarter is netted, and how a zero net is treated (unverified for S as well).
- That the libro registro's clave 09 and the 349's key I describe the same operations (they appear to, since both come from reverse charge on an EU provider).
