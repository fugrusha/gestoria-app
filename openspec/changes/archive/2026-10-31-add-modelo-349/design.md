# Design

## Context

See proposal.md for motivation. Current state:

- `Income` has `client_name`, a free-text `client_tax_id` (`String(32)`, nullable) and `operation_type` (taxable, exempt, non_subject, reverse_charge). Nothing records the client's country.
- Reports live in `app/services/reports.py`. `_quarter_bounds` and `_load_period` are the single path to a quarter's entries; `_load_period` returns incomes and expenses together. Money is `Decimal` rounded with `money()`.
- Validation follows one pattern (assets): shape checks in the Pydantic schema (`model_validator`), and checks that need stored values on a PATCH in the endpoint, judged on the values the entry would have afterwards.
- The frontend never does arithmetic on money. `ReportsData` holds one `httpResource` per report keyed on entity and period; `Modelo303View` is the template for a quarterly view (period selector, scope and draft notices, loading / error / retry, copy button with `formatAeat`). All text is an i18n key in `i18n-es.ts` / `i18n-en.ts`, guarded by `i18n-keys.spec.ts`.
- Existing Modelo 303 already reports the base of non-subject incomes as one figure; it does not say who they were issued to.

## Goals / Non-Goals

**Goals:**
- Let the user prepare the quarter's Modelo 349 for services provided from the ledger, with every income that might belong on it either included or visibly flagged, never silently dropped.
- Keep the change additive: no existing endpoint, field or report figure changes, and existing rows keep working without a data migration.

**Non-Goals:**
- Purchases of services (key I), goods, rectifications of earlier periods, monthly periodicity and the quarterly threshold (the annual option no longer exists), a separate accrual date, the upload file, VIES lookups, Modelo 347 and Modelo 100.
- Deciding for the user whether a service is subject to Spanish IVA. The operation type they chose on the income is trusted.

## Decisions

### D1. Eligibility is derived from existing fields plus a country, not a new operation type
An income qualifies when `operation_type == non_subject`, `client_country` is an EU member other than ES, and `client_tax_id` is present with the country's VAT prefix. See the `tax-reports` spec for the rules and scenarios.

- Why: it leaves `OperationType`, the Modelo 303 and 390 computations and their specs untouched, and the user already classifies these invoices as non-subject for the 303.
- Alternative: a new `intra_eu_service` operation type. Rejected: it changes a four-value enum used by two ledgers, both forms, the generated types and the 303 grouping, to record something the country already says.
- Alternative: an explicit boolean on the income. Rejected: it can contradict the country and the operation type and adds a third thing to keep in step.
- Trade-off: a non-subject EU income that is not a B2B service under the general rule would be listed. The draft notice and the user's own classification are the safeguard.

### D2. `client_country` is a nullable two-letter code, validated in two places
`Income.client_country` is `String(2)`, nullable, with no default. The schema rejects anything that is not two upper-case ASCII letters. It does not check membership in the ISO list, so an unassigned code is accepted and simply never qualifies.

- The prefix rule (EU country other than ES with a tax id that starts with letters different from the country's VAT prefix) is a pure function in the new `app/core/eu.py`. The create schema calls it; the PATCH endpoint calls it on the merged values, like the asset amortization check. A tax id with no leading letters is accepted and never rewritten.
- `app/core/eu.py` holds the EU-27 ISO codes, the ISO-to-VAT-prefix map (Greece `EL`, every other member its own code) and `normalise_vat`. Northern Ireland (`XI`) and the UK are not in the set: services follow the UK rules.
- Alternative: infer the country from the VAT prefix and add no column. Rejected: it breaks for clients without a number, for non-EU clients, and for Greece.
- Alternative: validate against all ISO codes. Rejected as upkeep with no behaviour gained.

### D3. Classification is one pure function with a closed set of reasons
For each non-subject income in the quarter, one function returns either `operator(country, vat)` or `review(reason)` or `not applicable` (non-EU, Spain). Reasons are `missing_country`, `missing_vat_number`, `vat_prefix_mismatch`; `non_positive_total` is added after grouping. Incomes of other operation types are never classified.

- Why one function: the report, its tests and any later export share one definition of "belongs on the 349".
- `normalise_vat` upper-cases and strips spaces, dots and hyphens before comparing and grouping, so "de 123 456 789" and "DE123456789" are one operator. The stored value is not changed; the report shows the normalised form, which is also what gets copied.

### D4. Grouping, naming and ordering
Qualifying incomes are grouped by (country, normalised VAT) and summed as `Decimal`. The name is the `client_name` of the latest income by issue date (ties: the later one by creation order). Operators are ordered by country then VAT number; review items by issue date then invoice number. `operaciones` counts the incomes in the group.

- A group whose summed base is `<= 0` stays in `operadores` and is also marked, so the user sees the figure and the warning together (spec: non-positive total).

### D5. Response shape
`GET /entities/{id}/reports/modelo-349?year&quarter` returns:

```
period            "2026-T2"
operadores[]      { country, vat_number, name, clave: "S", base, operaciones, revisar: bool }
total_base        Decimal, sum of operadores[].base
total_operadores  int
revisar[]         { income_id, invoice_number, issue_date, client_name, reason }
```

- `operadores[].revisar` marks the non-positive case; `revisar[]` lists unclassifiable incomes. They are different things: the first is an operator that is shown, the second an income that is not.
- Names follow the existing report schemas (`Modelo130Summary`, `Modelo303Summary`). `clave` is always `"S"` now and is a field so keys E, A or I can be added without changing the shape.
- The route sits in `endpoints/reports.py` with `Depends(get_owned_entity)`, `year: int`, `quarter: int` with `ge=1, le=4`, exactly like the 303.

### D6. Where the computation lives
`compute_modelo_349` is added to `app/services/reports.py` and reuses `_quarter_bounds`. It needs only incomes, so it gets its own incomes-only query next to `_load_period` instead of loading expenses it would ignore. The module is split only if the 349 code outgrows about 80 lines.

### D7. Quarter attribution is by issue date
Same as every other report. AEAT attributes an operation to the period in which its IVA accrues (Reglamento del IVA art. 80.3; for a service normally when it is performed, or on collection of an advance), and an invoice to a business may be issued until the 15th of the following month. The two can fall in different quarters. This is accepted as a proxy and the scope notice says so explicitly; an income issued in the first days of a quarter for a service of the previous one is the case to watch. A separate service date on the income is the proper fix and is left for later.

### D8. Migration
One Alembic revision after `ac4931b5ee59` adds `incomes.client_country String(2) NULL`; downgrade drops it. No backfill: existing non-subject incomes appear under review as `missing_country` until the user completes them, which is the intended prompt. Verified like the earlier revisions: upgrade, downgrade, upgrade on Postgres, then `alembic check`. Tests keep using in-memory SQLite.

### D9. Frontend: view
`Modelo349View` mirrors `Modelo303View`: `ReportsData.modelo349(entityId, period)` as an `httpResource` keyed on entity and period, `PeriodSelector` with the quarter, scope and draft notices, loading / error / retry states, and a copy status region. It shows a table of operators (country, VAT in `.mono`, name, key, base with the unit in the header) with the backend's `total_base` and `total_operadores`. Each row has two icon buttons that copy the VAT number and the base through `formatAeat`; a failed copy opens the same snackbar as the 303. Review items are a separate notice list with a sentence per reason (i18n keys `m349.reason.<reason>`, built with a literal prefix so the key guard sees them) and a hint to complete the income in Ingresos. A route `/modelo-349` and a nav link in the Modelos AEAT group.

### D10. Frontend: country input and data
The income dialog gets a select for the country. Its options are a static list of ISO 3166-1 alpha-2 codes in a new `core/countries.ts`, EU members first and the rest after, with names from `Intl.DisplayNames` in the current language, so no country name is hand-translated. Choosing an EU country other than Spain shows the prefix hint on the tax id field.

- The prefix hint needs the ISO-to-VAT-prefix table, which duplicates `app/core/eu.py`. It is 27 pairs of static data, not a business rule, and unlike the backend enums it cannot be derived from the OpenAPI schema. Both sides test the same explicit table (including Greece `EL`).
- Alternative: a backend endpoint serving the table. Rejected: a network call and a loading state for static data.
- Alternative: no hint, rely on the backend's 422. Rejected: the spec asks for the hint, and the 422 arrives only after submit.
- `schema.ts` is regenerated; the request type then carries `client_country` and the dialog sends it only when set, and sends `null` to clear it.

### D11. Docs
`roadmap.md` (Phase 1 status and the Modelo 100 / filings-record deferral), `mission.md` (core capabilities), and the Reports and Frontend paragraphs of `CLAUDE.md`. `DESIGN.md` is unchanged unless the operators table needs a new pattern.

## Risks / Trade-offs

- [A non-subject EU income with no VAT number would be taxable B2C in Spain, and the user may have mis-set it] → It is listed for review with its reason and never counted; the draft notice says to check.
- [Existing incomes have no country, so the first 349 may list many for review] → Intended: it is the prompt to complete them. They stay editable in Ingresos, and the review list links the reason to that screen.
- [AEAT facts] → Checked in `ai-docs/modelo-349-research.md`. Confirmed: key S conditions, VAT number as a 2-letter prefix plus up to 15 characters (Greece `EL`; GB and XI never accepted for services), amounts with two decimals in the file, deadlines. Unverified there and therefore not claimed by the app: how the web form takes the VAT number and typed amounts (hence copy buttons give the prefixed number and `1500,00` and the scope notice does not promise the form accepts them), a business client with no VAT number (listed for review, never counted), which special-localisation services qualify, which state's rules decide the accrual date, whether a zero-net operator is omitted or reported with base 0 (shown with a warning), the third-month threshold case, penalties for invoicing without ROI membership, and use of the simplified census form 037.
- [Quarterly filing is only allowed while the quarter and each of the four before it stay at or below EUR 50,000 (services included)] → Not computed or warned about here; the user must switch to monthly returns when the threshold is crossed. Listed as a deferred follow-up.
- [Quarter by issue date can differ from AEAT's accrual date] → Accepted in D7 and stated to the user.
- [VAT prefix table exists in two places] → One explicit test table on each side; it is stable data.
- [Credit notes and rectifications of earlier periods are not modelled] → Net-negative operators are flagged; the scope notice says rectifications are excluded.
- [Income default withholding is 15 %, wrong for EU clients that do not withhold] → Existing behaviour, not changed here; worth a separate change.

## Migration Plan

Deploy the migration with the backend, then the frontend. Both are backward compatible: the new column is nullable and the new endpoint and route are additive. Rollback is the downgrade revision plus the previous frontend build; nothing else depends on the column.
