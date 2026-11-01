# Proposal

## Why

Running the app locally takes about ten manual steps spread over two directories (`backend/` and `frontend/`): pick a Python 3.12+ interpreter (the system `python3` here is 3.9), create a virtualenv, copy `.env.example`, start Postgres, install both sets of dependencies, apply Alembic migrations, then start two servers; tests have two separate commands in two places. These steps are written down in `CLAUDE.md` and the READMEs but nothing runs them, so each fresh clone or new shell repeats them by hand and the Python version trap is easy to hit.

## What Changes

- Add a root `Makefile` as the single entry point, including `mk/dev.mk` and `mk/test.mk`, with a `make help` target that lists every target.
- Dev targets: `setup` (backend venv from `PYTHON ?= python3.12` with a clear failure if the interpreter is older than 3.12, `.env` copied from `.env.example` when missing, `pip install -e ".[dev]"`, `npm ci`), `db` (start Postgres via the existing compose file), `migrate` (`alembic upgrade head`), `api` (migrate, then uvicorn with reload) and `web` (`ng serve`), the last two run in separate terminals.
- `clean-deps` removes `backend/.venv` and `frontend/node_modules` to force a clean reinstall.
- Test targets: `test-backend` (pytest), `test-frontend` (`npm test -- --watch=false`) and `test` (both). None of them needs Docker or a running backend.
- Mention the targets in `CLAUDE.md`, `backend/README.md` and `frontend/README.md` where the manual commands are listed; the manual commands stay documented.

No application code, dependency, API or database change.

## Capabilities

### New Capabilities

None. This is developer tooling; the system's behaviour does not change, so the change opts out of specs (`skip_specs: true`).

### Modified Capabilities

None.

## Impact

- New files: `Makefile`, `mk/dev.mk`, `mk/test.mk`.
- Docs touched: `CLAUDE.md` (Commands section), `backend/README.md`, `frontend/README.md`.
- Requires GNU/BSD `make` (present on macOS) and the same prerequisites as today: Python 3.12+, Node/npm, Docker for the dev database.
- Out of scope: any production deploy or rollout target (no Dockerfile, prod compose file, reverse proxy or server exists yet; to be a separate change once a host is chosen), a combined `make dev` that starts both servers, CI, lint or format targets, `gen:api` and Alembic autogenerate targets.
