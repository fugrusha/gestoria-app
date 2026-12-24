# Design

## Context

No linter is configured. Prettier is a frontend dev dependency but no target runs it. `Makefile`
includes `mk/*.mk`, and targets appear in `make help` through their `##` comment. Backend dev tools
live in the `dev` extra of `pyproject.toml`, outside `requirements.lock`; `make setup` reinstalls
them when `pyproject.toml` changes. There is no CI.

Counts below were measured on 2026-12-24 with Ruff 0.17.8, ESLint 10.17.0, typescript-eslint 8.77.0
and angular-eslint 22.9.0. The frontend was measured on a copy of `src/`.

## Goals / Non-Goals

**Goals:** a `make lint` that passes on the current tree and fails on a new violation, with every
source edit free of runtime effect.

**Non-Goals:** see "Out of scope" in `proposal.md`.

## Decisions

### 1. Ruff rules: `E4, E7, E9, F, I`, set with `select`

Pyflakes, the pycodestyle errors that are not formatting, and import order. 45 findings outside
Alembic revisions: 27 `I001`, 14 `F821`, 3 `F401`, 1 `E741`.

Rejected: Ruff's own default set (378 findings in 0.17.8, and it changes between releases), which is
why `select` is explicit; and adding `B`, `UP`, `E501` (91 `B008` hits are the normal FastAPI
`Depends` idiom; line length 100 gives 1355 hits).

### 2. Frontend rules: the angular-eslint generated defaults

`*.ts`: `@eslint/js` recommended, typescript-eslint recommended, angular-eslint `tsRecommended`,
inline template processor, `app` prefix selector rules. `*.html`: `templateRecommended` and
`templateAccessibility`. The generated `src/app/api/schema.ts` is ignored. 7 findings.

Rejected: the `stylistic` and type-checked presets (more churn, not asked for).

### 3. Run ESLint through an npm script, not `ng lint`

`package.json` gets `"lint": "eslint src --max-warnings 0"`, and the make target calls it, like the
test target. Warnings fail too: `use-lifecycle-interface` and unused disable directives report at
warning level, which ESLint alone does not turn into a non-zero exit.
Rejected: plain `eslint src`, which lets a new warning pass `make lint`. Also rejected: the `@angular-eslint/builder` `ng lint` target, which adds a package and `angular.json`
configuration for the same result.

### 4. Fix existing findings; no baseline

Rejected: a baseline or blanket `noqa`, which keeps the debt invisible for only 52 findings.

| Finding | Handling |
| --- | --- |
| `I001` in `app`, `tests`, `alembic/env.py` | `ruff check --select I --fix` |
| `I001` in `alembic/versions/*` | `per-file-ignores`: applied revisions are history and the template generates this order. Other rules still apply there. |
| `F821` in `app/models` (forward references in `Mapped[...]`) | Import the names under `if TYPE_CHECKING:`. No runtime import, so no cycle. |
| `F401` (3) | Delete the unused imports |
| `E741` (1, a test) | Rename the variable |
| `no-irregular-whitespace` (2) | Rule options `skipTemplates` and `skipComments`; the non-breaking spaces are deliberate and stay byte for byte |
| `no-unused-expressions` (`auth/login.ts`) | Rewrite the ternary as `if`/`else` |
| `no-unused-vars` (2) | Delete the unused import and the unused test helper |
| `no-output-native` (`core/ledger-table.ts`, output `copy`) | Inline disable with reason. Rejected: renaming the output, which changes the component's interface. |
| `no-this-alias` (`core/save-blob.spec.ts`) | Inline disable with reason: the test captures the clicked element |

### 5. Make targets in `mk/lint.mk`

`lint: lint-backend lint-frontend`, stopping at the first failure like `make test`. Backend runs
`.venv/bin/ruff check .` from `backend/`, so `app` is detected as first party. Exact version pins for
all new tools, so a new release cannot turn the check red by itself.

## Risks / Trade-offs

- [Reordered imports change import-time behaviour, for example model registration] → `make test`
  must pass; `alembic check` against the dev database must report no new operations.
- [Conflicts with changes in flight] → run the fix commands again after rebasing; do not merge import
  blocks by hand.

## Migration Plan

No deploy step and no schema change. Rollback is reverting the commit.

## Screen sizes

No screen changes on web or mobile.

## Not modelled and unverified against AEAT

No tax figure, date or status changes, so Modelos 130, 303, 349 and 390, the libro registro and the
invoice PDF are unaffected. Nothing here needs AEAT verification.
