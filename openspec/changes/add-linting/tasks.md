# Tasks

No runtime behaviour may change. Findings are handled as in the table in `design.md`, decision 4.
There are no UI tasks, so no browser check.

## 1. Backend

- [x] 1.1 Add `ruff==0.17.8` to the `dev` extra, configure `[tool.ruff.lint]` (design decisions 1
      and 4), and add `lint-backend` in `mk/lint.mk`. Verify: after `make setup`,
      `make lint-backend` runs Ruff and reports only the findings listed in the design, and
      `backend/requirements.lock` is unchanged.
- [x] 1.2 Fix the backend findings. Verify: `make lint-backend` and `make test-backend` pass,
      `alembic check` on the dev database reports no new upgrade operations, and no file under
      `backend/alembic/versions/` changed.

## 2. Frontend

- [x] 2.1 Add the four pinned dev dependencies, `frontend/eslint.config.js`, the `lint` npm script
      and `lint-frontend`. Verify: `make lint-frontend` reports only the findings listed in the
      design, and runtime `dependencies` in `package.json` are unchanged.
- [x] 2.2 Fix the frontend findings. Verify: `make lint-frontend` and `make test-frontend` pass,
      `npm run build` succeeds, and the diff leaves every user-visible string unchanged.

## 3. Integration

- [x] 3.1 Add the `lint` target and list it under "Commands" in the root `AGENTS.md`. Verify:
      `make help` shows the three targets, `make lint` passes, and a temporary unused import on each
      side makes it fail (then remove it).
