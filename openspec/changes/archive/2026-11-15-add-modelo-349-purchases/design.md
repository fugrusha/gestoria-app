# Design

## Context

`compute_modelo_349` (`backend/app/services/reports.py`) loads the quarter's incomes, runs each through `_classify_349` (a `(country, vat)` tuple, a `Modelo349ReviewReason`, or `None`) and groups the placed ones. `Modelo349Operator.clave` is typed `Literal["S"]` ("a field so other keys can be added later"). The only consumer of the report is `reports/modelo-349-view`, whose table already has a key column.

Everything a purchase needs is stored: `Expense.provider_country`, `provider_tax_id`, `operation_type`, and the same `vat_matches_country` validation as incomes. `app/core/eu.py` already has `is_foreign_eu`, `normalise_vat` and `has_vat_prefix`. The libro registro export derives clave `09` from `reverse_charge and is_foreign_eu(provider_country)`; AEAT's description of that clave is "adquisiciones intracomunitarias de bienes y prestaciones de servicios" (`ai-docs/libro-registro-research.md`). No column or migration is needed. See proposal.md for the why, and `ai-docs/modelo-349-research.md` for what is verified for key S.

## Goals / Non-Goals

**Goals:**
- One classification rule shared by incomes and gastos, so the two keys cannot drift.
- A report shape that cannot mix the two keys in one figure.

**Non-Goals:**
- Any ledger, model or migration change.
- Making the 349 and the libro registro share one function. Their populations are close but not identical (the libro does not require a matching prefix, it sends such a gasto to review for its own reasons). A test can compare them, as the 130 is reconciled today.

## Decisions

**1. One classifier over a small neutral view of an entry.** `_classify_349` takes `(operation_type, country, tax_id)` plus the key's qualifying operation type (`NON_SUBJECT` for S, `REVERSE_CHARGE` for I) and returns the same three outcomes. Income and gasto callers pass their own fields. Alternatives: duplicate the function for gastos (the repository already has three copies of the VAT-prefix rule, a fourth classifier is worse), or a protocol on both models (heavier than three arguments for a pure function).

**2. Group by `(clave, country, vat_number)`.** A counterparty can be both client and provider, and AEAT lists the two keys as separate records. Sort by key (S then I), then country and VAT, so the output is deterministic. Alternative: nest gastos under a separate list. Rejected: it doubles the view's table and the copy logic for no gain.

**3. Per-key totals, not one total.** Replace `total_base` and `total_operadores` with `totales`, a list of `{clave, base, operadores}` that always has both S and I (zero when empty). A single figure that adds services provided and bought is not a number anyone files, and it would break the 303 consistency rule. Alternatives: keep `total_base` meaning S only and add `total_base_i` (leaves a field whose meaning silently narrowed), or keep the sum and add the split (invites misuse). This is a breaking change to the response, acceptable because the 349 view is the only consumer and `schema.ts` is regenerated in the same change.

**4. A neutral review item.** `Modelo349ReviewItem` becomes `{source: "income" | "expense", entry_id, reference (invoice number or null), date, party_name, reason}`, replacing `income_id`, `invoice_number`, `issue_date`, `client_name`. The reasons are unchanged; the view picks "client" or "provider" wording from `source`, and sorts incomes and gastos together by date then reference. Alternative: a second list `revisar_gastos`. Rejected: two review sections in the view for the same action, and the sorting rule says one list.

**5. Gastos are read like incomes are.** A `_load_expenses` mirroring `_load_incomes`, by `expense_date` and created order. Operator name from the latest entry. A gasto's `base_amount` is used as is, credit notes negative, the same non-positive flag.

**6. Everything is a service.** No goods flag exists, and adding one is a model, migration and dialog change for a case this entity does not have. The scope note says so (spec: "Purchases are taken as services").

**7. No change to 303, 390 or libro registro.** The consistency rule in the spec is checked by tests, not by shared code.

## Risks / Trade-offs

- [Key I conditions not read in primary sources] → The first task researches them into `ai-docs/modelo-349-research.md` before the code is written, and the design is revised if the research contradicts the mirror rule. Anything still open stays marked UNVERIFIED in the view's notes and `CLAUDE.md`.
- [A goods purchase is reported as services] → Stated in the view and in `CLAUDE.md`; the user can leave the gasto out of reverse charge or ignore the row.
- [Period by expense date, not accrual] → Same stated assumption as for incomes. A purchase invoice is often dated after the service, so the quarter boundary is where it can be wrong.
- [Breaking response shape] → One consumer, changed in the same commit; backend tests assert the new shape and the frontend spec is updated.
- [The 349 and the libro registro disagree on which gastos are EU acquisitions] → A reconciliation test over the same fixtures, and the difference (a prefix mismatch goes to review in both, but for different reasons) is documented rather than hidden.

## Open Questions

- Whether a provider without a VAT number can ever be reported (research task). It does not change the build: such a gasto is listed for review either way.
