# Local development targets.
# First run:  make setup db migrate     then, in two terminals:  make api   /   make web

# The backend needs Python 3.12+; the system python3 is often older.
PYTHON ?= python3.12

VENV      := backend/.venv
PIP_STAMP := $(VENV)/.installed
NPM_STAMP := frontend/node_modules/.installed

.PHONY: setup db migrate api web clean-deps lock

setup: backend/.env $(PIP_STAMP) $(NPM_STAMP) ## Create the venv and .env, install backend and frontend dependencies

# Created only when absent, never overwritten.
backend/.env:
	cp backend/.env.example $@

# The venv is created only when absent, after checking the interpreter version.
$(VENV)/bin/python:
	@$(PYTHON) -c 'import sys; sys.exit(sys.version_info < (3, 12))' 2>/dev/null || { \
		echo "error: '$(PYTHON)' is missing or older than Python 3.12 (the backend needs 3.12+)."; \
		echo "Install 3.12+ and run: make setup PYTHON=/path/to/python3.12"; \
		exit 1; }
	$(PYTHON) -m venv $(VENV)

# Reinstalled only when pyproject.toml or the lockfile changes. The locked runtime versions go in
# first (hash-checked, the same set the production image installs); pip then adds the project,
# pytest and Ruff and leaves those pins alone. pip cannot install an editable project in hash mode, hence two steps.
# After editing the dependencies in pyproject.toml, run `make lock` before this.
$(PIP_STAMP): backend/pyproject.toml backend/requirements.lock | $(VENV)/bin/python
	cd backend && .venv/bin/python -m pip install --require-hashes --no-deps -r requirements.lock
	cd backend && .venv/bin/python -m pip install -e ".[dev]"
	touch $@

# Reinstalled only when the lockfile changes (npm ci wipes node_modules first).
$(NPM_STAMP): frontend/package-lock.json
	cd frontend && npm ci
	touch $@

db: ## Start Postgres (docker compose) and wait until it accepts connections
	cd backend && docker compose up -d
	@# -h localhost forces TCP: during first-time init the server listens on its socket only.
	@cd backend && for i in $$(seq 1 30); do \
		docker compose exec -T db pg_isready -h localhost -U gestoria -d gestoria >/dev/null 2>&1 && exit 0; \
		sleep 1; \
	done; \
	echo "error: Postgres was not ready after 30s (see: cd backend && docker compose logs db)"; exit 1

migrate: ## Apply database migrations (alembic upgrade head)
	cd backend && .venv/bin/alembic upgrade head

api: migrate ## Migrate, then run the API with reload on :8000 (own terminal)
	cd backend && .venv/bin/uvicorn app.main:app --reload

web: ## Run the Angular dev server on :4200, proxying /api to :8000 (own terminal)
	cd frontend && npm start

# Runs in a Python 3.12 Linux container (the production image's interpreter and platform), so
# nothing is installed on the host. Existing pins are kept: only a change in pyproject.toml moves
# them, unless you ask for newer releases with `make lock LOCK_ARGS=--upgrade`.
LOCK_ARGS ?=
lock: ## Recompile backend/requirements.lock (pinned, hashed) from pyproject.toml (needs Docker)
	docker run --rm -v "$(CURDIR)/backend:/work" -w /work -e HOME=/tmp -e PIP_DISABLE_PIP_VERSION_CHECK=1 --user "$$(id -u):$$(id -g)" \
		python:3.12-slim-bookworm sh -c \
		'python -m pip install --quiet --no-warn-script-location pip-tools==7.7.0 && \
		python -m piptools compile pyproject.toml --generate-hashes --strip-extras --quiet --output-file requirements.lock $(LOCK_ARGS)'

clean-deps: ## Delete backend/.venv and frontend/node_modules (reinstall with make setup)
	rm -rf backend/.venv frontend/node_modules
