# Tasks

## 1. Makefile skeleton and test targets

- [x] 1.1 Create the root `Makefile` (`.PHONY`, `help` as default goal listing targets from `## description` comments, `include mk/*.mk`) and verify `make` and `make help` print the target list
- [x] 1.2 Create `mk/test.mk` with `test-backend` (pytest from `backend/` via `.venv/bin/pytest`, `ARGS` passed through), `test-frontend` (`npm test -- --watch=false` from `frontend/`) and `test` (backend then frontend, stops at first failure); verify `make test-backend`, `make test-frontend` and `make test` pass with Docker stopped, and `make test-backend ARGS="tests/test_entities.py::test_entity_isolation_between_users"` runs only that test
- [x] 1.3 Verify `make test` exits non-zero when a backend test is made to fail temporarily (revert the change afterwards) and does not start the frontend run

## 2. Dev targets

- [x] 2.1 Create `mk/dev.mk` with `PYTHON ?= python3.12`, the version check and `setup`: venv only when `backend/.venv` is absent, `.env` copied from `.env.example` only when missing, `pip install -e ".[dev]"` and `npm ci` guarded by stamp files; verify `make setup` on the current checkout, a second `make setup` that does nothing, and `make setup PYTHON=python3` (3.9) that fails with the version message and creates no venv
- [x] 2.2 Add `db` (compose `up -d` in `backend/`, then a bounded `pg_isready` wait that fails clearly on timeout); verify it returns only once Postgres accepts connections and that running it twice is harmless
- [x] 2.3 Add `migrate` (`alembic upgrade head`) and `api` (depends on `migrate`, then `uvicorn app.main:app --reload`); verify against the dev database that `make migrate` applies both existing revisions and `make api` serves `http://localhost:8000/health`
- [x] 2.4 Add `web` (`npm start` in `frontend/`) and `clean-deps`; verify `make web` serves `http://localhost:4200` and signs in against `make api`, and that `make clean-deps` removes `backend/.venv` and `frontend/node_modules` so `make setup` restores them
- [x] 2.5 Verify the full fresh-clone path end to end in a scratch copy of the repo (`git clone` into the scratchpad): `make setup db migrate`, then `make api` and `make web` in two terminals, then `make test`

## 3. Documentation

- [x] 3.1 Update the Commands section of `AGENTS.md` and the setup steps of `backend/README.md` and `frontend/README.md` to point to `make help` and the main targets, keeping the manual commands as reference; verify every `make` command written in the docs runs as written
