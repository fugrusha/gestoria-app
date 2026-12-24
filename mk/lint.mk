# Lint targets. They only report; they never rewrite files.

.PHONY: lint lint-backend lint-frontend

lint: lint-backend lint-frontend ## Run the backend and frontend linters (stops at the first failure)

lint-backend: ## Run Ruff on the backend (app, tests, scripts, Alembic)
	cd backend && .venv/bin/ruff check .

lint-frontend: ## Run ESLint on the frontend (TypeScript and templates)
	cd frontend && npm run lint
