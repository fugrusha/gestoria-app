# Proposal

## Why

Neither side of the project has a linter, so unused imports, undefined names and Angular template
mistakes are caught only by review or by tests. The existing code is close to clean under a
conventional rule set, so adding the check now is cheap.

## What Changes

- Ruff lints the backend, including tests, scripts and Alembic files.
- ESLint (with typescript-eslint and angular-eslint) lints the frontend's TypeScript and templates,
  including the template accessibility rules.
- New targets: `make lint` (both), `make lint-backend`, `make lint-frontend`. They only report;
  they do not rewrite files.
- Existing violations are fixed in this change, so `make lint` passes from the first day. No baseline
  file. Measured on the current tree: 45 backend findings and 7 frontend findings.
- The few exceptions are explicit and narrow: import order is not checked in existing and future
  Alembic revisions, two rule options cover deliberate non-breaking spaces, and two lines carry an
  inline disable with its reason.
- `AGENTS.md` lists the new command.

## Out of scope

Formatting (`ruff format`, running Prettier over the tree, line length), type checking (mypy,
type-aware ESLint rules), stricter rule families (bugbear, pyupgrade and others), style rules for
stylesheets, pre-commit hooks, CI (the repository has none) and editor settings. No behaviour, API,
database or UI change.

## Capabilities

### New Capabilities

None. This is developer tooling with no observable product behaviour, so the change sets
`skip_specs: true`.

### Modified Capabilities

None.

## Impact

- New development dependencies, pinned: `ruff` (backend); `eslint`, `@eslint/js`,
  `typescript-eslint`, `angular-eslint` (frontend). Runtime dependencies,
  `backend/requirements.lock` and the production image are unchanged.
- New files: `mk/lint.mk`, `frontend/eslint.config.js`. Changed: `backend/pyproject.toml`,
  `frontend/package.json` and its lockfile, `AGENTS.md`.
- Small source edits, mostly import order, in about 35 files. This can cause merge conflicts with work
  in flight (`lock-issued-invoices`, `add-casilla-column`,
  `replace-password-auth-with-google-sign-in`).
- After pulling the change, `make setup` installs the new tools.
