# Design

## Context

See proposal.md for the motivation and scope, and `ai-docs/foreign-currency-research.md` for the sources (cited here as "the research"). Today an `Income` holds `base_amount` in euros and everything reads it: `compute_modelo_130/303`, the 349, the libro registro export, the invoice PDF and the lists. Nothing knows about a currency. `Income.iva_amount`, `irpf_withholding_amount` and `total_amount` are properties computed from `base_amount` with `money()` (ROUND_HALF_UP).

What the research settles and this design uses:
- One conversion date serves IVA and IRPF: the devengo, not the payment (LIVA 79.Once with 75; V0992-16 and V0933-17 for the IRPF). The invoice's IVA cuota must be in euros at that rate (RD 1619/2012 art. 12).
- The law names a Banco de España rate; the DGT (V2630-17) accepts the ECB reference rate as the benchmark and Directive art. 91(2) obliges Spain to accept it. The ECB's own caveat is "information purposes only".
- ECB data: `https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?format=csvdata`, no key, daily, USD per 1 EUR, history from 1999-01-04, nothing on weekends and TARGET closing days.

Constraints from the project: money is a decimal string end to end and the browser does no arithmetic on it (`core/money.ts`); the SQLite tests cannot reach the network, so no test may call the ECB; the generated `src/app/api/schema.ts` is committed; `core/i18n-keys.spec.ts` fails on an unused or missing key; migrations are checked on the Postgres container.

## Goals / Non-Goals

**Goals:**
- A foreign-currency ingreso whose euro figures are fixed when it is saved, with the original amount, rate, rate date and source kept beside them, so no report changes.
- A rate the user sees before saving and can overwrite, that the save never fetches again.
- A PDF that satisfies RFACT art. 12 (cuota in euros, rate and date stated) for a taxable invoice.

**Non-Goals:**
- Gastos, payments, exchange differences, bank account currency, contact default currency, libro registro currency columns (see the proposal).
- Currencies other than USD in the UI. The code path is generic, and adding PLN or GBP is one entry in `app/core/currencies.py`, one option in the select and one test.
- Any claim that the ECB rate satisfies the AEAT beyond what the research verified; see Open Questions.

## Decisions

### 1. `base_amount` stays the euro figure; five columns beside it

`incomes` gets `currency String(3) NOT NULL server_default 'EUR'`, `original_amount Numeric(12,2) NULL`, `exchange_rate Numeric(18,8) NULL`, `exchange_rate_date Date NULL` and `exchange_rate_source String(10) NULL` (values `ecb`, `manual`, a `StrEnum`). A euro income has the last four null. Every reader of `base_amount` is unchanged, which is the reason for the shape.

Alternatives:
- *Store only the original amount and convert on read*: every report would join a rate and a later rate edit would rewrite filed quarters. Rejected; the snapshot is the point ("copy, not join", as for contacts and bank accounts).
- *A separate `income_currency` table*: no second row is ever needed per income. Rejected.
- *A separate devengo-date column beside `exchange_rate_date`*: the research says the conversion date is the devengo and the observation date is where the rate came from. Storing only the observation date loses "which day did the user ask for" when it differs. Kept to one date (the user chooses the date the rate is for, the observation date is what the ECB answered and is what is stored) because the question "which day was asked" is answerable from the issue date or the user's edit, and a second date nobody reads is a second thing to keep consistent. Revisit if a prepayment (devengo at collection, 75.Dos) ever needs the two apart.

### 2. The base is derived by one function, in the backend

`app/core/currencies.py` holds `SUPPORTED_FOREIGN = ("USD",)`, `convert_to_euros(amount, rate) -> Decimal` (`money(amount / rate)`, plain `Decimal`, no float) and the rate type (`Decimal`, > 0, at most eight decimals). The income schema and the preview endpoint both call it, so the two cannot disagree (a spec scenario pins that). Rate is units of currency per 1 EUR, as the ECB publishes it, so euros = original / rate.

Validation lives in `IncomeBase`/`IncomeCreate` as a model validator keyed on `currency`:
- `EUR`: `base_amount` required; the four foreign fields must be absent or null.
- foreign: the four foreign fields required; `base_amount` must be absent.

`base_amount` becomes `Decimal | None = None` on input; on `IncomeRead` it stays required, so reads are unchanged. The generated create type therefore has an optional `base_amount`, which the frontend narrows.

`IncomeUpdate` is judged on the merged values as the VAT-prefix rule already is, in the endpoint (it needs the stored row): build the values the income would have, run the same rules, then set `base_amount` from `convert_to_euros` only when the patch touched `currency`, `original_amount` or `exchange_rate` (so a description edit never changes the base, even if a rule or rounding changed later). Switching a foreign income to `EUR` clears the four fields and keeps the converted base unless the patch sends one. An explicit `base_amount` on a foreign income is a 422 whatever else the patch holds. 422 for rule violations, as elsewhere.

### 3. The save never calls the ECB

Alternatives: the backend fetches the rate on create/patch when none is sent (one request, always consistent), or the client always sends the rate. Chosen: the client sends the rate and the source, always. Reasons: the user sees and can overwrite the rate before saving (V2630-17 lets a taxpayer use another representative source, used consistently); a save does not fail because a third party is down; tests of the income endpoints need no fake provider; and the stored rate is exactly the one on screen. The cost is that the API trusts the sent rate, so `source: "ecb"` is a label, not proof. That is acceptable for a one-user tool and the label is what the PDF prints; a check against the cache on save would turn a deleted cache row or an outage into a failed save. Noted as a risk.

### 4. Rate lookup: a small provider, a cache table, one window query

`GET /exchange-rates?currency=USD&date=YYYY-MM-DD` (router `app/api/v1/endpoints/exchange_rates.py`, `/exchange-rates`, `get_current_user` only: the data is public, no `get_owned_entity`).

`app/services/ecb_rates.py` defines `RateProvider` (a Protocol: `fetch(currency, start, end) -> list[Observation]`) and `EcbRateProvider`, an `httpx` client with a 5 s timeout that requests

```
GET https://data-api.ecb.europa.eu/service/data/EXR/D.<CCY>.EUR.SP00.A
    ?format=csvdata&startPeriod=<date-10d>&endPeriod=<date>
```

and parses `TIME_PERIOD` and `OBS_VALUE` from the CSV with `csv` and `Decimal` (never a float). A FastAPI dependency `get_rate_provider` returns it; tests override it with a fake, as `get_db` is overridden. The only live call is the manual check in the tasks.

Resolution (`resolve_rate(db, provider, currency, date)`):
1. Cache hit for `(currency, date)` returns it.
2. Otherwise fetch the window `[date-10d, date]`, store every observation returned (cache rows are immutable: insert if absent, never update), and answer the latest observation at or before `date`. Empty window → 404. Provider failure or an unreadable body → 502, nothing stored.

A window rather than `lastNObservations=1`: it needs only `startPeriod`/`endPeriod` (verified in the research), caches several days at once and ten days spans any run of weekends and TARGET closures (Easter and Christmas runs are at most five). A non-working day is not cached under its own date, so asking for it again calls the ECB again; that is rare and the answer is cheap. The alternative of caching the date-to-observation mapping was left out.

Cache table `exchange_rates(currency String(3), rate_date Date, rate Numeric(18,8), source String(10), PRIMARY KEY (currency, rate_date))`, with no `entity_id`: public data, shared by all users. A concurrent double insert is handled by catching the primary-key `IntegrityError` and re-reading. An in-process `lru_cache` was the lighter option; the table also gives the lookup an answer during an ECB outage, which the research asks for ("keep a fallback") and survives a restart.

The answer is `{currency, requested_date, rate_date, rate, source}` with `rate` as a string.

### 5. Preview endpoint instead of arithmetic in the browser

`GET /exchange-rates/convert?amount=&rate=` returns `{base_amount}` from `convert_to_euros`. It exists only because `CLAUDE.md` forbids arithmetic on money in the browser and a read-only euro base next to the original amount is the information the user needs to check the rate. Amount: at most two decimals; rate: above zero, at most eight. The form debounces and drops stale answers by using an `httpResource` keyed on the typed values. If it turns out to be too much surface, the fallback is to show the euro base only after saving; nothing else depends on it.

### 6. The PDF prints the invoice currency, the cuota in euros and the rate

The price, subtotal, VAT, withholding and total of a foreign income are in its currency. The income gets non-persisted properties for that side, `original_iva_amount`, `original_irpf_withholding_amount` and `original_total_amount` (`None` for a euro income), computed from `original_amount` with the same formulas and `money()`. The euro cuota printed beside them is `income.iva_amount`, the stored-base figure that the 303 uses, so the number on the invoice is the number filed.

The two sides can differ by a cent in principle (VAT on 1000.00 USD converted vs VAT on the converted base); the invoice states both and says which is the euro one, and the filed figure is always the euro one, as RFACT art. 12 requires.

Layout: column and total labels become `Price, USD` and `TOTAL, USD` (the label already reads `Price, EUR` today); under the totals, for a taxable operation only, `VAT amount, EUR 193,73` and `Exchange rate: 1 EUR = 1,0840 USD (ECB reference rate, 14.11.2026)`; a manual source prints `(rate entered manually, 14.11.2026)`. Non-taxable invoices print neither line (RFACT art. 12 asks only for the cuota), so the legal mention in the notes stays the only explanation. The rate is formatted with a comma and at least four decimals (a new `format_rate` in `app/core/formatting.py`), from the `Decimal`, never a float. The text never says "Banco de España".

### 7. Frontend shape

- `core/exchange-rates.ts`: `ExchangeRates` service with `lookup(currency, date)` and `convert(amount, rate)` (`httpResource`s keyed on signals, so a superseded request is cancelled, which gives the "latest date wins" behaviour).
- `core/money.ts`: `parseRateInput` (comma or dot, at most eight decimals, above zero, digits kept as typed). The amount parser stops at two decimals, so the rate cannot reuse it.
- `IncomeForm`: `currency` joins the Signal Form model. The foreign fields (original amount, rate text, rate date) are kept apart from the model like `contactId` and the payment account, as `linkedSignal`s seeded from the income being edited or copied:
  - `rateDate` follows `issueDate` until the user edits it (`rateDateEdited`), the same pattern as the invoice number suggestion;
  - the looked-up rate fills the rate field only while `rateTyped` is false; typing sets `rateTyped` and the source becomes `manual`; a looked-up rate sets source `ecb`;
  - nothing is looked up when an existing income is opened; only a change of currency or of the rate date triggers it, so opening an old invoice never rewrites its stored rate;
  - the rate, rate date and source the form filled in are not unsaved changes; the currency, original amount and a typed rate or date are, as in `hasChanges()` today.
- Request: a foreign currency sends `currency`, `original_amount`, `exchange_rate`, `exchange_rate_date`, `exchange_rate_source` and no `base_amount`; euro sends `base_amount` as before (and `currency: "EUR"` only on create, where the backend default also applies).
- Copy: the source's currency and original amount are carried, the rate and its date are not, so the lookup runs for today's date; the source's `exchange_rate_source` is not carried either.
- A spec that opens an income form must now also answer `GET /exchange-rates?...` and `GET /exchange-rates/convert?...` when it chooses a foreign currency, or `whenStable()` waits (the project's known gotcha); euro-only specs are unaffected.

### 8. Migration (one revision after `d5b2e8a41c93`)

Add the five income columns (`currency` with `server_default 'EUR'`, the rest nullable), and create `exchange_rates`. No data step: every existing income is a euro one. Downgrade drops the columns and the table; a foreign income keeps its euro base and loses its original amount and rate, which is acceptable for a downgrade. Checked with upgrade, downgrade, upgrade and `alembic check` on the Postgres container, once with a euro income already present.

### 9. `httpx` becomes a runtime dependency

It is a dev dependency today (the test client). It moves to `dependencies` in `backend/pyproject.toml`; no other new package.

## Risks / Trade-offs

- [The `ecb` source is a label the client sends] → The PDF prints what the user saw. A mismatch cannot move any figure because the euro base follows the stored rate, not the source. Mitigation if it ever matters: compare against the cache on save.
- [The ECB API is down or slow] → 5 s timeout, a clear 502, cached days still answered, and the form lets the user type the rate.
- [The ECB changes the CSV layout or an unsupported series answers HTML] → the parser requires the two columns and a decimal, else 502; a manual check against the live API is a task.
- [Checked against the live ECB on 2026-11-18, once, by hand (task 4.3)] Through the API on a scratch Postgres database: Friday 2026-11-13 gave 1.1052 and Monday 2026-10-12 (a Spanish holiday the ECB works through) gave 1.1181, both equal to the ECB's own CSV for that single day; Saturday 14 and Sunday 15 November answered Friday's 1.1052 with that date as the observation; the cache then held one row per observation (16 rows, 16 distinct keys) and, with the ECB made unreachable, a cached date still answered 200 while an uncached one gave 502 and stored nothing. One finding changed the code: a window with no observation (the Saturday alone, a date in 2030) comes back as **HTTP 200 with an empty body**, not a header-only CSV and not a 404, so an empty body is read as "no observations" (then 404 here) and not as a provider error; an unknown series (`XYZ`) is a real 404, which stays a provider error and cannot happen because currencies are validated first. The unit tests pin both behaviours; no automated test touches the network.
- [The rate is a convention, not a verified AEAT rule] → the form and the PDF label it ("ECB reference rate", "information purposes only") and the research records what is and is not verified. See Open Questions.
- [PDF VAT in the invoice currency and the euro cuota can differ by a cent] → both are printed and labelled, the euro one is what the 303 reads.
- [An edit of the rate or amount on an invoice that was already issued or filed] → as for any income field today, nothing locks an issued invoice (VeriFactu is deferred); the euro base changes and so does the quarter it sits in. No new guard.
- [Retroactive rates: the ECB sometimes corrects a published value] → the cache never updates a row, so an income and a later lookup can differ; the stored rate on the income is what counts.

## Migration Plan

Deploy the migration (adds columns and a table, no data change), then the backend, then the frontend. Rollback: downgrade the revision after removing the frontend; foreign incomes keep their euro base. No data needs backfilling.

## Open Questions

These are the research's unverified points. They can be answered later without changing the specs, the approach or the tasks, because the rate and its date are editable and stored per income:

- When the devengo falls before the ECB's ~16:00 CET publication on day D, is the rate dated D or D-1 right? The lookup answers the rate of the requested day when it exists. The user can set the rate date to D-1.
- Does the AEAT require notifying the use of the ECB rate (Directive art. 91(2) allows it)? No Spanish text read says so.
- Does an unpaid USD invoice need revaluing at a quarter end for the Modelo 130, or only at 31 December? Nothing is computed; there is no exchange-difference figure.
- Which rate does a credit note take (the original invoice's or the new devengo's)? Credit notes are not modelled in the app.
- Whether a non-subject USD service needs a euro line on the invoice or the 303 any conversion note. The invoice prints none; the euro base reaches the books through the ledger.
