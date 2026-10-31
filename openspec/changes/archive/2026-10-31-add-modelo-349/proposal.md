# Proposal

## Why

The author invoices companies in other EU countries without Spanish IVA. Those services are not subject to Spanish IVA by the localisation rules, and each quarter they must be listed in Modelo 349 (declaración recapitulativa de operaciones intracomunitarias), one line per client with its EU VAT number. The app already reports these invoices in Modelo 303 only as one non-subject total, and its ledgers cannot tell an EU client from any other: an income has no client country, and the client tax id is free text. The user therefore cannot prepare the 349 from the app and has to rebuild the client list by hand every quarter.

## What Changes

- Add an optional `client_country` (ISO 3166-1 alpha-2 code) to incomes, validated, and keep `client_tax_id` as the client's EU VAT number. When the country is an EU member other than Spain and a VAT number is given, its prefix must match the country (Greece writes `EL`, not `GR`). Existing incomes keep a null country.
- Add a Modelo 349 report to the backend for one entity, year and quarter, covering only **services the entity provides** to EU businesses (operator key S): operators grouped by country and VAT number with the sum of their bases.
- An income belongs to the report when it is non-subject, its client country is an EU member other than Spain, and it has a VAT number with the matching prefix. Incomes that look like they belong but cannot be classified (no country, no VAT number, prefix mismatch) are listed for review instead of being dropped, and an operator whose net total is not positive is flagged.
- Add a Modelo 349 view to the web app: period selector (year and quarter), the operators table with copy buttons for the values typed into the Sede Electrónica, a review list, and scope and draft notices.
- Add a client-country input to the income dialog.
- Add the `/modelo-349` route and navigation link; update `roadmap.md`, `mission.md` and `CLAUDE.md`.
- Regenerate `frontend/src/app/api/schema.ts`.

## Capabilities

### New Capabilities
- `web-modelo-349-view`: shows one quarter's Modelo 349 operators for services provided, with the period choice, review list, loading and failure states, scope and draft notes, and navigation.

### Modified Capabilities
- `tax-reports`: adds Modelo 349 computation for services provided to EU businesses, with its eligibility rules, grouping, review list and quarter attribution.
- `ledger-entries`: incomes record an optional client country and validate it, including the VAT prefix of EU clients.
- `web-income-ledger`: the income form offers the client country and shows it when editing.

## Impact

- Backend: `Income` model gains `client_country`; new Alembic revision (nullable column, no data change); income schemas and validation; new `app/core/eu.py` (EU members, VAT prefixes); `Modelo349Summary` schema, `compute_modelo_349` and a `GET /entities/{id}/reports/modelo-349` route behind `get_owned_entity`; new tests.
- Frontend: new `reports/modelo-349-view`, a method on `ReportsData`, route and nav link, income dialog field, i18n keys in both catalogues, regenerated `schema.ts`.
- Modelo 130, 303 and 390 are unchanged in behaviour.
- Assumption: the quarter of an operation is the quarter of the income's issue date, like every other report. AEAT attributes an operation to the period in which the IVA accrues (art. 80.3 of the Reglamento del IVA), and an invoice to a business may be issued until the 15th of the next month, so the two can differ at a quarter boundary. The view says so (see `ai-docs/modelo-349-research.md`, section 6).
- Out of scope: purchases of services from EU suppliers (key I), goods (keys E, A and the rest), rectifications of earlier periods, monthly periodicity and the EUR 50,000 quarterly threshold that forces it (Spain counts services in it; the annual option no longer exists), a separate service/accrual date, the AEAT upload file, VIES validation of VAT numbers, Modelo 347, and Modelo 100 (deferred to later development).
- AEAT facts were checked against primary sources in `ai-docs/modelo-349-research.md`. Still unverified there: how the web form takes the VAT number and typed amounts, and whether an operator whose same-period net is exactly zero is omitted or reported with base 0.
