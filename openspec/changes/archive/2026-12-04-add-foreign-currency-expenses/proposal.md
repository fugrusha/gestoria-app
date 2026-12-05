# Proposal

## Why

USD ingresos already preserve the invoice amount and conversion rate, but USD service invoices received from providers still require manual euro conversion outside the app. Extending the same snapshot-based flow to gastos makes recurring software, API and other service costs traceable while keeping the accounting books and tax reports in euros.

## What Changes

- Let gastos record EUR (the default) or USD, with the original pre-tax base, exchange rate, observation date and source. Derive the euro base on the backend, without fetching rates during a save.
- Add the existing ECB lookup, manual override and backend euro preview to the create/edit gasto form, with Spanish and English wording. Keep IVA treatment independent of currency and provider country.
- Preserve stored rates when editing; copies retain the currency and original amount but obtain a new rate for their new date.
- Keep report figures and libro registro rows in EUR. Existing expenses and imported euro records retain their amounts.
- Preserve the existing asset-link rules: any linked asset's cost follows the converted euro base, annual amortization stays in euros, and a rejected conversion or asset validation changes neither row.
- Verify the outstanding service-expense conversion questions against primary tax sources before implementing the accounting behaviour; retain explicit caveats where evidence remains incomplete.

Scope is USD **service invoices** without foreign-tax handling. This change does not add a goods/services classifier, physical-goods or customs support, foreign-tax recovery, supplier-cuota overrides, payments, bank/card spreads, exchange gains/losses, revaluation, bank-account currencies, contact currency defaults, credit notes or additional currencies. It does not repair the existing reverse-charge IVA self-assessment gap.

## Capabilities

### New Capabilities

None. Extend the existing ledger and form capabilities.

### Modified Capabilities

- `ledger-entries`: expense currency snapshots, derived euro amounts, partial-update validation and euro-only reporting/export guarantees.
- `web-expense-ledger`: USD entry, rate lookup/override, euro preview, currency-aware copying and amortization validation.
- `asset-purchase-link`: explicitly use the euro base for linked costs, including changes caused by amount or rate edits.

## Impact

- Backend: expense model, request/response schemas, create/update endpoints, shared currency validation as appropriate, and an Alembic migration with EUR defaults.
- Frontend: expense form, expense API wrappers, generated API types and shared currency-specific form behaviour/wording where appropriate; no generic ledger-form rewrite.
- Tests: API validation and tenancy, legacy EUR compatibility, asset atomicity, report/export reconciliation, create/edit/copy and lookup failures.
- Reuse the existing authenticated exchange-rate endpoints/cache; no new runtime dependency or external service.
- Update the foreign-currency research, roadmap and owning-folder behaviour notes during implementation.
