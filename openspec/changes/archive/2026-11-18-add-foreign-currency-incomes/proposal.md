# Proposal

## Why

The user invoices clients outside the euro area (USD first, PLN and GBP possible later), and an ingreso can only hold euros today, so the conversion is done by hand outside the app and the amount the client was actually billed is lost. The research (`ai-docs/foreign-currency-research.md`) shows one conversion date serves IVA and IRPF alike (the devengo, not the payment), so the euro figure can be fixed when the invoice is entered. Every report already reads `base_amount` in euros, which makes this a small step: record the currency, the original amount and the rate, and derive the euro base from them.

## What Changes

- An ingreso gets a **currency** (ISO 4217, `EUR` by default; `USD` is the only foreign one offered for now). For a foreign currency it also stores the **original amount** typed in that currency, the **exchange rate** (an exact decimal, units of currency per 1 EUR), the **rate date** (the ECB observation date the rate comes from) and the **rate source** (`ecb` or `manual`).
- For a foreign-currency ingreso `base_amount` stays the euro figure but is **derived**: the original amount divided by the rate, rounded once to the cent by the backend. The API refuses a `base_amount` sent with a foreign currency. A euro ingreso is exactly as today, and every ingreso that exists keeps currency `EUR` and no original amount.
- IVA, IRPF withholding and total are computed in euros from that base, so Modelos 130, 303, 349 and 390, the libro registro export and the entity summary change in no figure.
- New **rate lookup**: `GET /exchange-rates?currency=USD&date=` returns the ECB euro reference rate for the date, or for the latest earlier day that has one (weekend, TARGET holiday), with the date it really comes from. The backend asks the ECB's data API, caches every observation it reads (a published rate never changes) and answers a clear error when the ECB cannot be reached. The save never calls the ECB: the rate the user saw is the rate stored, and the user can overwrite it by hand (source `manual`).
- New **conversion preview**: `GET /exchange-rates/convert?amount=&rate=` returns the euro amount, so the form shows the euro base without any arithmetic in the browser.
- The **invoice PDF** of a foreign-currency ingreso prints price, subtotal, VAT, withholding and total in the invoice currency; when it carries VAT it also prints the IVA cuota in euros and the rate with its date and source ("ECB reference rate"), as RD 1619/2012 art. 12 asks. A non-taxable one prints no euro line.
- The **ingreso form** gets a currency select. A foreign currency replaces the base-amount field with the original amount, a rate (filled from the lookup, editable), a rate date (following the issue date until edited), the source and a read-only euro base. The ECB's "for information purposes only" caveat is shown beside the rate. If the lookup fails the user types the rate and the form still saves. A copy keeps the currency and the original amount and looks the rate up again for the new date.
- Spanish and English copy for all of it.

Out of scope: foreign-currency gastos, a payment entity and any exchange difference between the invoice and the payment, bank account currency and BIC/SWIFT, a contact's default currency, the tax calculator, and currency columns in the libro registro (it carries euros). Left open and recorded as unverified in the design: whether the ECB rate of day D or D-1 applies when the devengo is before the ~16:00 CET publication, whether the AEAT must be told that the ECB rate is used, the quarter-end revaluation for the Modelo 130, and credit notes.

## Capabilities

### New Capabilities
- `exchange-rates`: the ECB reference-rate lookup (date resolution to the latest earlier working day, cache, failure behaviour, supported currencies) and the stateless conversion preview.

### Modified Capabilities
- `ledger-entries`: an income records a currency, original amount, rate, rate date and source; the euro base is derived for a foreign currency and validated on the merged values; existing incomes stay euro; reports read the euro base.
- `invoice-pdf`: amounts of a foreign-currency invoice in its currency, the IVA cuota in euros and the rate line when there is VAT; the "amounts are in euros" scenario no longer holds for them.
- `web-income-ledger`: the currency select, original amount, rate, rate date and source fields, the lookup and its failure, the euro preview, the caveat, copy behaviour and the Spanish and English copy.

## Impact

- Backend: `Income` (five columns, derived base and the original-currency amounts the PDF prints), `app/schemas/income.py` (a currency-dependent validator, `base_amount` optional on input), `app/api/v1/endpoints/incomes.py` (derive on create and on the merged values of a patch), new `app/core/currencies.py`, `app/models/exchange_rate.py` (the cache), `app/services/ecb_rates.py` (a provider behind a FastAPI dependency, so tests use a fake and no test calls the network) and `app/api/v1/endpoints/exchange_rates.py`, `app/services/invoice_pdf.py` and `app/core/formatting.py`; one Alembic migration (columns with a `EUR` server default, plus the cache table), checked on the Postgres container. `httpx` moves from the dev to the runtime dependencies.
- Frontend: `incomes/income-form` (+ html, scss), a small `exchange-rates` data service in `core/`, a rate parser in `core/money.ts` (up to eight decimals; the amount parser stops at two), i18n keys in both catalogues, regenerated `src/app/api/schema.ts`, and the form specs.
- External: the ECB data API (`data-api.ecb.europa.eu`, no key, no documented rate limit). A new runtime dependency on a third-party service, used only on a lookup of an uncached date.
- Docs: `CLAUDE.md` (invoices and ledger paragraphs), the roadmap (the foreign-currency item becomes partly done), a pointer from the research file.
- No change to any Modelo, the libro registro export or import, the 349, contacts or bank accounts.
