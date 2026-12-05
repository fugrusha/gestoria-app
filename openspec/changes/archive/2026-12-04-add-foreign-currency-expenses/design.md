# Design

## Context

See `proposal.md` for motivation and scope. This design is necessary because the change crosses persistence, API validation, Angular form state and linked-asset accounting.

Observed implementation:

- Incomes already store a currency snapshot and derive euro `base_amount` with `convert_to_euros` in `backend/app/core/currencies.py`. The create schema validates a complete snapshot; the income endpoint validates merged PATCH values before mutating the row.
- `backend/app/models/expense.py` currently stores only a euro base. Its IVA, deductible base/IVA and total properties derive from that base. Reports read those properties and bases; they do not need currency-dependent arithmetic.
- `backend/app/api/v1/endpoints/expenses.py` checks nested asset cost against the incoming base and updates a linked asset only when `base_amount` is in the changes. Both paths must also handle a derived base.
- The Angular 22.2 form uses Signal Forms. `frontend/src/app/incomes/income-form.ts` implements lookup/manual/edit/copy state; `core/exchange-rates.ts` already exposes reusable lookup and conversion resources.
- The existing `asset-purchase-link` spec permits linked assets only for taxable, fully deductible expenses outside accounts 680-682. Reverse-charge assets remain unsupported.
- `ai-docs/foreign-currency-research.md` covers the general primary-source framework but explicitly marks gasto-specific confirmation as incomplete. Its closing description of the app predates the income implementation and must not be mistaken for current source.

## Goals / Non-Goals

**Goals**

- Reuse the income currency convention without introducing divergent rates, rounding or provenance meanings.
- Make expense/asset changes atomic, validating the resulting euro cost before mutation.
- Keep current EUR clients, imported expenses, report classification, routes and tenant isolation compatible.
- Keep automatic form values distinct from user changes and prevent stale resources from affecting display or asset validation.

**Non-Goals**

- No new goods/services flag or enforcement based on supplier name/country: supported and verified use is service invoices, with visible limitations.
- No widening of asset eligibility, accounting report fixes or replacement of the two deliberately separate ledger forms.
- No USD invoice PDF generation for provider invoices and no stored original-currency IVA/total properties solely for symmetry with incomes.

## Decisions

### 1. Store the same five-field snapshot on Expense

Add `currency` (string length 3, non-null, application and server default EUR), `original_amount` (`Numeric(12, 2)`), `exchange_rate` (`Numeric(18, 8)`), `exchange_rate_date` and `exchange_rate_source` (`ecb`/`manual`, stored consistently with incomes). The latter four are nullable only because EUR expenses have none.

`original_amount` means the provider's **pre-tax invoice base**, not the card debit or invoice total. `base_amount` always means euros. Reuse `Currency`, `ExchangeRateSource`, `OriginalAmount`, `ExchangeRate`, `rate_text` and `convert_to_euros`; do not add another supported-currency list.

Alternative: store only a euro amount with notes. Rejected because it loses the typed amount and rate evidence. A currency-specific ledger/report model would needlessly duplicate euro reporting rules.

### 2. Share currency rules narrowly, not through endpoint imports

EUR create requires a euro base and rejects non-null foreign fields. USD create requires the four foreign fields and rejects a supplied euro base. PATCH validates the merged state, rejects explicit null currency/base, and derives the base when currency/original amount/rate is supplied. Provenance-only or date-only patches do not revalue a row. Returning to EUR clears foreign fields and retains the converted base unless an explicit new base is supplied.

Extract the income endpoint's currency-state/patch logic into a small shared helper that accepts snapshot values and produces validated changes; resource wording can distinguish income from expense. Keep Pydantic field types and create validation consistent, sharing a narrowly scoped check rather than importing an endpoint or building a generic CRUD hierarchy. Keep income API behaviour covered by its existing tests.

All currency validation completes before assigning expense or asset fields. Save never calls the ECB or joins the rate cache. The source remains a client-provided provenance label, not a server attestation.

Alternative: copy the entire income validation into expenses. Rejected because two state-transition implementations would drift, especially for EUR/USD transitions and explicit nulls.

### 3. Convert before the asset checks

Create:

```text
validated currency snapshot --> euro base --> asset eligibility/cost checks
                                              |
                                              v
                                   create expense + optional asset
                                              |
                                              v
                                           commit once
```

PATCH first constructs all resulting values and the derived euro base. For a linked asset, validate continued eligibility and cost against its existing annual amortization; only then set the expense fields and asset cost together. This includes currency transitions, not only an explicit base edit. A rejected request leaves both rows unchanged. Provenance-only changes leave the cost alone.

Annual amortization stays a manually entered euro figure; neither rate changes nor currency transitions convert it. An existing standalone asset may link to an eligible USD expense using its stored euro base. Keep acquisition/start-of-depreciation dates independent of invoice or rate-date edits.

This preserves existing link semantics for any eligible capitalized service, without expanding to goods/customs or enabling reverse-charge asset links.

Alternative: disallow currency changes on linked expenses. Rejected because the existing API permits corrections to the base and already defines how cost follows it.

### 4. Extend the expense form using the established currency interaction

Add currency/original amount/rate/rate date to the expense Signal Form model. Use generated `currencyValues`, existing labels and shared `ExchangeRates`. Keep field validation conditional on EUR versus USD. Request bodies contain decimal strings only and omit `base_amount` for USD.

New/copy rate dates follow `expenseDate` until the rate date itself is edited. A manually entered rate remains manual and is never replaced, even if an earlier lookup finishes. Stored USD edits keep their snapshot; changing only `expenseDate` does not silently revalue them. Copies keep the original amount/currency and existing contact-copy semantics, but not the source's rate, converted base or amortization.

Share reusable currency validation/formatting and, where needed, a currency-only state helper with the income form. Keep expense-specific contact, category, asset and save logic in `ExpenseForm`; do not introduce form inheritance or a configurable universal ledger form. Any extracted state must preserve the tested income interactions.

Use primitive computed lookup/conversion keys to avoid identity-triggered HTTP churn. A preview is current only when its input key matches and its resource is resolved for that key; resource values retained during reload or error cannot validate an asset. Do not copy the formatted euro string into money comparisons: retain the backend's raw decimal string and format only for display.

For a new amortized USD expense, compare annual EUR amortization to that raw euro base. While conversion is pending/failed, show why validation is unavailable and block combined submission. An ordinary USD expense can still save a valid snapshot when preview conversion is unavailable: the save does the same authoritative conversion locally on the backend. The backend remains authoritative for existing linked-asset validation, since its annual amount is not loaded by the expense form.

Keep the current two-column/phone layout and translated labels; move genuinely shared currency wording out of income-only keys when reused. Clearly label the original base as USD, euro preview and annual amortization as EUR. Automatic lookup/preview updates do not make a pristine form dirty.

### 5. Retain euro-only downstream contracts

Reports, Modelo 349 qualification and libro registro columns do not change. Add integration fixtures pairing USD expenses with equivalent EUR expenses to prove identical results, partial deductibility and asset exclusion from current expenses. Test EU reverse-charge services under key I and non-EU exclusion separately; USD is not a country or an IVA classification.

Libro registro imports still create EUR expenses because the source format has no currency data. Re-exporting/importing a USD expense can preserve euro amounts but cannot reconstruct the USD snapshot; existing import matching remains based on the euro fields and never overwrites an existing row.

Alternative: introduce currency columns in the AEAT workbook. Rejected because the normalized export is euro-only.

### 6. Treat tax-source checking as a bounded prerequisite

Before accounting implementation, update `ai-docs/foreign-currency-research.md` against primary BOE/AEAT/DGT sources for initial valuation of USD service expenses, the devengo/rate-date distinction and foreign-tax exclusions. Start with PGC NRV 11, LIRPF/LIS references and LIVA art. 79.Once already cited there. Distinguish general provisions applying to expenses from income-only consultas; do not claim a new gasto-specific ruling without finding one.

The proposed product convention is the same as incomes: an editable lookup date defaulting to the invoice date, stored observation date and manual rate override. It is not a claim that invoice date always equals legal accrual. Preserve caveats for the intraday ECB publication issue and prior-working-day convention where direct guidance remains unavailable. Do not make payment-date conversion, quarterly revaluation or foreign-tax treatment an implicit part of this feature.

If primary evidence contradicts the single-snapshot convention for the supported service scope, stop implementation and revise the planning artifacts before building the accounting behaviour. A missing gasto-specific consulta alone does not turn a general statutory rule into a verified expense-specific ruling; record the actual strength and limits of evidence.

## Risks / Trade-offs

- **A service invoice carries foreign sales tax or a supplier's separately stated euro IVA differs by a cent** -> State these limits visibly; this change adds neither foreign-tax accounting nor a cuota override. Do not silently treat foreign tax as deductible Spanish IVA.
- **Reverse-charge results can be mistaken for a complete Modelo 303/390** -> Preserve the existing warnings and report gap; USD support changes only the base conversion, not the missing self-assessed IVA computation.
- **A stale preview permits an invalid amortization** -> Key/current-status checks and pending/error tests; server validates again before mutation.
- **Shared extraction regresses income editing or manual-source handling** -> Keep income regression tests and limit extraction to currency rules/state, not full forms.
- **An invoice date differs from devengo** -> Editable rate date and explicit guidance. Reporting period continues to follow the existing expense date; a separate accrual-period feature is out of scope.
- **No goods/services flag means scope is not machine-enforced** -> Document service-only support in form guidance and behaviour notes; do not infer goods/services from currency or country.
- **Rate changes can rewrite earlier report figures and asset cost** -> Preserve current editable-ledger semantics; never refresh stored rates automatically.

## Migration Plan

1. Add the five expense columns in a new Alembic revision. Populate existing records via the EUR server default, leave the four foreign fields null and do not update any amount column.
2. Verify upgrade/downgrade/upgrade and `alembic check` on a disposable Postgres database with representative pre-change expenses and linked assets. SQLite tests alone cannot establish migration/FK correctness.
3. Regenerate the committed frontend OpenAPI types after schema changes; narrow optional defaulted response fields and string-only input amounts in `expenses-data.ts`.
4. Deploy the backend migration/API before the matching frontend. Old EUR callers continue to work; no backfill or external rate calls are needed.
5. To roll back application behaviour, disable USD entry or restore the older frontend while retaining the additive database columns and currency-aware backend. Do not run an old backend that can freely edit euro bases of existing USD rows. Schema downgrade must refuse to discard non-EUR snapshots; take a backup and use a deliberate data-preservation/conversion plan before any destructive downgrade.
