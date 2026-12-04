# Proposal

## Why

A purchase that is an asset for IRPF (for example a EUR 1,500 laptop) has no correct way into the books today. Entered only as a bien, its IVA never reaches Modelo 303, so the deductible cuota (EUR 315 on the laptop) is lost. Entered also as a gasto, Modelo 130 deducts the price in full and again through the amortization. The two taxes need one invoice read two ways: IVA once, in full, in the period of the invoice (an ordinary purchase in casillas 28/29, since a laptop is below the EUR 3,005.06 bien de inversión threshold), and only the amortization in Modelo 130. `ai-docs/asset-iva-research.md` confirms this from AEAT and BOE texts.

## What Changes

- An asset can point at the gasto that is its invoice (`Asset.expense_id`, nullable, at most one asset per gasto). The gasto stays the source of the base, IVA, provider and date; the asset carries only the amortization.
- Modelo 130 no longer counts a gasto that has an asset attached as a current gasto; only the asset's amortization counts. Modelo 303 and 390 read the gasto as they do today and need no change.
- A linked asset's acquisition cost is the invoice base and follows it when the gasto's base changes. Its acquisition date is the start of depreciation: prefilled from the invoice date, editable.
- Version one covers only fully deductible purchases: a gasto can have an asset only if it is taxable, 100 % deductible and not in the `amortizaciones` category. An asset whose IVA is not deductible (for example a laptop also used privately at the same time) stays a standalone asset with its cost entered including IVA, as today.
- The create gasto dialog gets a toggle "this is amortized" that reveals the amortization amount, method and start date, and saves the gasto and its asset together or not at all.
- The assets screen shows a linked asset's cost as read-only, with a pointer to the gastos screen, and the delete confirmation warns that the gasto then counts in Modelo 130 as a gasto again.
- Existing assets, which have no link, behave exactly as before.
- API only in this change: linking an existing asset to an existing gasto (and unlinking) through `PATCH` of the asset. There is no screen for it.

Not changed: the amortization method options and their first-year proration (their basis in AEAT text is unverified), a check of the annual amount against the simplified table (10 % to 26 % of cost), investment-goods regularization and casillas 30/31 (only above EUR 3,005.06), purchases of assets from abroad, and the IVA carry-forward in Modelo 303, which is a separate change.

## Capabilities

### New Capabilities
- `asset-purchase-link`: how an asset points at its invoice gasto: the one-to-one link, which gastos qualify, the cost and date rules, creating both together, and what editing or deleting either side does.

### Modified Capabilities
- `tax-reports`: Modelo 130 excludes a gasto with an attached asset from gastos deducibles; Modelo 303 and 390 are unaffected by the link.
- `web-asset-ledger`: a linked asset shows its cost read-only and points to its gasto; the delete confirmation and the screen note describe the link.
- `web-expense-ledger`: the create dialog can also create the gasto's asset in one step; a gasto that has an asset says so when edited.

## Impact

- Backend: `models/asset.py` (new column, unique, with an Alembic migration), `schemas/asset.py` and `schemas/expense.py`, `api/v1/endpoints/assets.py` and `expenses.py`, `services/reports.py` (the 130 gastos query). The 303 and 390 code is untouched.
- Frontend: the expense dialog and its spec, the asset dialog, list and specs, `assets-data` and `expenses-data`, the regenerated `src/app/api/schema.ts`, and the i18n catalogues (Spanish and English).
- Docs: the `AGENTS.md` paragraphs on reports and the `amortizaciones` overlap, and the roadmap status.
- Fiscal basis: `ai-docs/asset-iva-research.md`. Its UNVERIFIED items (private-use tolerance, first-year proration, base in casillas 28/30 for partial deductibility) are not relied on.
