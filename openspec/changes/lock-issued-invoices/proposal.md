## Why

An issued invoice could still be edited or deleted, and a deleted highest number was suggested again. Spanish invoicing
expects correlative numbers and corrections made by a factura rectificativa (RFACT arts. 6 and 15, see
`ai-docs/invoice-legal-research.md`).

## What Changes

- **BREAKING**: an issued income can no longer be changed (except its account) or deleted.
- A factura rectificativa por diferencias, with its own `R` number series, corrects it.
- The libro registro export writes the rectificativa's `R1`-`R4` invoice type.

## Capabilities

### New Capabilities
- `issued-invoices`: locking issued invoices and rectifying them.

## Impact

Three nullable columns on `incomes` (migration `e8a4c6d91b57`), the income API and form. Deploy backend and migration before
the frontend.
