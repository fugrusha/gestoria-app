# Design

## Context

See proposal.md for the motivation. Current state that shapes the approach:

- The backend lives in `backend/` with a `.venv/` there (git-ignored); its commands must run from that directory because `app/config.py` reads `.env` relative to the working directory and `alembic.ini` sits there.
- The frontend lives in `frontend/`; `npm test -- --watch=false` and `npm start` run from there.
- `python3` on the author's machine is 3.9.6; the project needs 3.12+ (`requires-python`) and `python3.12` is at `/opt/homebrew/bin/python3.12`.
- `backend/docker-compose.yml` defines only the `db` service (Postgres 16) with no healthcheck, so `docker compose up -d --wait` cannot wait for readiness.
- Backend tests run on in-memory SQLite and frontend tests mock HTTP, so the test targets need neither Docker nor a running server.

## Goals / Non-Goals

**Goals:**
- From a fresh clone, `make setup db migrate` followed by `make api` and `make web` gives a working local app; `make test` runs both suites.
- Targets are idempotent and safe to re-run.

**Non-Goals:**
- Replacing the documented manual commands; they remain valid.
- Supporting Windows shells.
- Anything about production (see proposal, out of scope).

## Decisions

**One root `Makefile` including `mk/dev.mk` and `mk/test.mk`.** The two apps are always run together and a single entry point avoids `cd`-ing; the split keeps each file short. Alternative: a `Makefile` per app plus a delegating root one: three files to keep in sync for little gain. `.PHONY` is declared for every target and `help` is the default goal, so a bare `make` prints the target list (generated from `## description` comments, so it cannot drift).

**Recipes `cd` into `backend/` or `frontend/` and call tools by explicit path**, e.g. `cd backend && .venv/bin/alembic upgrade head`, never relying on an activated virtualenv, since `make` recipes run in fresh shells.

**`PYTHON ?= python3.12`, overridable (`make setup PYTHON=python3.13`).** `setup` runs a one-line check (`$(PYTHON) -c 'import sys; sys.exit(sys.version_info < (3, 12))'`) before creating the venv and, on failure, prints which interpreter was tried and how to override it. Alternative: pyenv/uv: adds a tool the project does not use. The venv is only created when `backend/.venv` does not exist, so a re-run does not rebuild it, and the install step is tied to `pyproject.toml` through a stamp file (`backend/.venv/.installed`) so `pip install -e ".[dev]"` re-runs only when dependencies change. `npm ci` is likewise tied to `package-lock.json` with a stamp under `node_modules`.

**`.env` is created from `.env.example` only when missing**, never overwritten. The example's `SECRET_KEY=change-me` is acceptable for local dev.

**`make db` starts the container then waits with a `pg_isready` loop** (`docker compose exec -T db pg_isready -U gestoria`, bounded, about 30 seconds, then a clear failure). Alternative: add a healthcheck to the compose file and use `--wait`: a nicer fix, but it edits infrastructure outside this change's scope; can be done later without changing the targets' names.

**`make api` depends on `migrate`**, so a new migration is never forgotten after a pull; `migrate` is also usable alone. `api` and `web` are separate foreground targets (run in two terminals). A combined `make dev` via `make -j2` is rejected: interleaved logs and unreliable Ctrl-C cleanup for two long-running servers.

**Test targets pass arguments through.** `test-backend` accepts `ARGS` (`make test-backend ARGS="tests/test_entities.py -k isolation"`) so single tests need no `cd`. `test` runs backend then frontend and stops at the first failure. Frontend always runs with `--watch=false`.

## Risks / Trade-offs

- [`make` on macOS is GNU Make 3.81, older than most documentation] → use only portable syntax: no `.ONESHELL`, no `$(file ...)`, no grouped targets.
- [Stamp files can say "installed" when they are not, e.g. after deleting `node_modules` partially] → `make clean-deps` (removes `backend/.venv` and `frontend/node_modules`) is provided, and deleting the directory removes its stamp, which forces a reinstall.
- [Port 5432 already used by another local Postgres] → `make db` fails with Docker's own error; documented in the help text, not worked around.
- [Docs list the same commands in three places] → the READMEs and `AGENTS.md` point to `make help` and keep the manual commands as the reference, so a Makefile change does not silently outdate them.
