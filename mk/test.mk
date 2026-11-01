# Test targets. Neither suite needs Docker or a running backend:
# backend tests use in-memory SQLite, frontend tests mock HTTP.

# Extra pytest arguments, e.g. make test-backend ARGS="tests/test_entities.py -k isolation"
ARGS ?=

.PHONY: test test-backend test-frontend

test: test-backend test-frontend ## Run the backend and frontend tests (stops at the first failure)

test-backend: ## Run pytest (ARGS="..." passes arguments through)
	cd backend && .venv/bin/pytest $(ARGS)

test-frontend: ## Run the frontend tests once (Vitest, no watch)
	cd frontend && npm test -- --watch=false
