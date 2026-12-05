# Tasks

## 1. Confirm the service-expense accounting boundary

- [x] 1.1 Extend `ai-docs/foreign-currency-research.md` using primary BOE/AEAT/DGT sources for initial valuation of USD service expenses, devengo versus invoice/payment dates and foreign-tax exclusions; verify the note includes source URLs, dates checked and a clear separation of confirmed general provisions, expense-specific evidence and unresolved points.
- [x] 1.2 Reconcile that evidence with the single-snapshot convention in `design.md`, correcting the research note's outdated app-status paragraph and retaining documented intraday/weekend caveats; verify there is no contradictory evidence left unaddressed before accounting implementation, and pause to revise this change if evidence would alter its contract.

## 2. Persist expense currency snapshots safely

- [x] 2.1 Add the five currency fields to `Expense`, reusing the existing currency/source conventions and numeric precision; verify model tests cover EUR defaults, USD snapshot round trips and unchanged euro-derived amount properties.
- [x] 2.2 Add an Alembic revision with EUR defaults and nullable foreign fields, without rewriting amount columns, plus a downgrade guard against dropping non-EUR snapshots; verify upgrade/downgrade/upgrade and `alembic check` on a disposable Postgres database, including legacy expense/asset values and refusal of a downgrade containing USD data.
- [x] 2.3 Add expense currency fields and conditional create validation to the Pydantic schemas using existing amount/rate types; verify tests reject missing/invalid snapshots, conflicting bases, unsupported currencies and explicit null currency/base, while unchanged EUR requests still pass.
- [x] 2.4 Document storage defaults, supported service-only scope and the guarded downgrade in `backend/AGENTS.md` and the relevant migration/run guidance; verify the documented field meanings and rollback procedure match the migration and schema tests.

## 3. Apply currency rules and preserve asset atomicity

- [x] 3.1 Extract narrowly shared snapshot/merged-PATCH validation from the income endpoint and use it in expense create/update, deriving euro bases with `convert_to_euros` before mutation; verify focused expense tests and the existing income currency tests pass, including EUR/USD transitions and date/provenance-only patches.
- [x] 3.2 Extend expense API tests for create/list/read, exact rate serialization, rounding, partial deductibility, all operation types, unchanged provider-country classification and unchanged legacy EUR behaviour; verify the complete currency scenario matrix in `specs/ledger-entries/spec.md` is covered and no save invokes the rate provider.
- [x] 3.3 Convert before nested asset validation and synchronize linked costs for every derived base change, retaining existing eligibility and annual EUR amounts; verify tests in `test_asset_expense_link.py` cover combined USD create, existing-asset linking, amount/rate/currency edits, independent dates and full rollback of both rows after rejection.
- [x] 3.4 Verify USD access preserves authentication, cross-user/cross-entity 404 behaviour and same-entity contact/asset checks using API isolation tests; update `backend/AGENTS.md` with snapshot/edit/asset semantics and confirm the documented examples match the tests.

## 4. Prove euro-only reports, export and import compatibility

- [x] 4.1 Add USD-versus-equivalent-EUR report fixtures covering mixed currencies, partial deductibility, linked-asset amortization, taxable and reverse-charge services; verify Modelo 130/303/390 return identical euro results under existing rules, including the unchanged reverse-charge self-assessment gap.
- [x] 4.2 Add Modelo 349 fixtures for USD EU service acquisitions with matching VAT numbers and USD non-EU services; verify key I uses the converted euro base and a US provider is excluded, independent of currency.
- [x] 4.3 Add API/workbook reconciliation coverage for USD expenses and eligible capitalized services; verify libro registro numeric cells and deductible totals match stored euro figures/Modelo 130, no currency columns appear, and later cache lookups change no saved amount or report.
- [x] 4.4 Extend import compatibility coverage and document the euro-only round-trip limitation in the foreign-currency research note; verify imports still create EUR expenses, matching existing USD records by euro fields skips rather than overwrites them, and no USD provenance is fabricated.

## 5. Add USD interactions to the expense form

- [x] 5.1 Regenerate `frontend/src/app/api/schema.ts` from the updated backend and narrow expense response/default fields and string-only input amounts in `expenses-data.ts`; verify expense data-service tests cover EUR and USD payloads and TypeScript accepts generated optional request bases without allowing numeric money in the wrapper.
- [x] 5.2 Add conditional currency/original-base/rate/rate-date fields, ECB lookup and manual-source behaviour to `ExpenseForm`, reusing existing resources and narrowly shared currency logic rather than abstracting both forms; verify form tests cover valid/invalid input, date following, weekend fallback, preserved edit snapshots, manual rates and late lookup responses, with income regressions passing if shared code changes.
- [x] 5.3 Add the read-only euro preview using current primitive input keys and explicit pending/error/stale handling; verify tests cover superseded conversions, empty inputs, lookup 404/502, cleared old rates and saving a valid non-amortized manual snapshot despite preview failure.
- [x] 5.4 Make annual amortization visibly EUR and validate it against the current raw euro preview, blocking combined submission when that preview is unavailable; verify tests reject 950.00 EUR against a converted 922.51 cost, accept 300.00 EUR, reject stale/pending previews and preserve input after backend asset rejection.
- [x] 5.5 Extend USD copy initialization without copying rate/provenance, converted base or amortization; verify form/page tests cover copies of ECB and manual sources, fresh rates for today's date, unchanged EUR copies and existing contact/copy-navigation semantics.
- [x] 5.6 Add Spanish/English field wording and visible service-only, devengo/default-date, foreign-tax and payment-difference caveats; update `frontend/AGENTS.md` with the currency/asset and resource-testing rules, verifying locale/translation-key tests and accessible field units/hints.
- [x] 5.7 Cover routing and unsaved-change behaviour for USD fields and automatic results; verify page tests ask before leaving user edits, do not ask for untouched automatically populated copies, preserve list state and return to the list on entity switch.
- [x] 5.8 Update `ai-docs/roadmap.md` to mark the implemented USD service-expense slice and preserve deferred payments, foreign taxes, goods/customs and report gaps; verify its status agrees with the feature tests and owning-folder behaviour notes.

## 6. Integration and completion checks

- [x] 6.1 Run `make test` and `npm --prefix frontend run build`; verify backend/frontend suites and the production build pass with the regenerated API types and without real ECB calls in automated tests.
- [x] 6.2 Check create, edit and copy USD gasto pages in the running browser at 1280px/390px, both languages and colour schemes per `frontend/DESIGN.md`; verify focused hints/errors, selects, scope guidance, manual lookup recovery and amortization pending/error states never overlap and Save/Cancel remain reachable.
- [x] 6.3 Run `openspec validate add-foreign-currency-expenses --strict` and review the final diff against all three delta specs; verify validation passes and no unrelated work, new currencies or excluded accounting behaviour entered the change.
