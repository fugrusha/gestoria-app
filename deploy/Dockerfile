# Production images for Gestoria App. Build context is the repo root:
#   docker build -f deploy/Dockerfile --target api .
#   docker build -f deploy/Dockerfile --target web .
# `deploy/compose.yaml` builds both; the runbook is ai-docs/first-deployment-guide.md.
#
# The database is NOT part of these images: PostgreSQL lives outside (a managed
# service) and is reached through DATABASE_URL. Nothing here creates or resets it.

# ---------------------------------------------------------------- frontend build
# Angular 22 needs Node ^22.22.3 || ^24.15.0 || >=26 (frontend/node_modules/@angular/build engines).
FROM node:24-slim AS frontend-build
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# The production configuration is the default of `ng build`; the output is dist/frontend/browser.
RUN npm run build

# ---------------------------------------------------------------- backend build
FROM python:3.12-slim-bookworm AS backend-build
ENV PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
WORKDIR /build
# Exactly the versions in backend/requirements.lock, each checked against its recorded hash
# (--require-hashes also refuses anything not pinned). Regenerate it with `make lock`.
# Only the dependencies are installed here; the application is copied as source in the api stage,
# so no build backend is downloaded and nothing unpinned reaches the image.
COPY backend/requirements.lock ./
RUN pip install --require-hashes --no-deps -r requirements.lock && pip check

# ---------------------------------------------------------------- api
FROM python:3.12-slim-bookworm AS api
ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1
RUN useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin gestoria
COPY --from=backend-build /opt/venv /opt/venv
# The application runs from source in the working directory: uvicorn puts it on sys.path and
# alembic.ini has `prepend_sys_path = .`. Alembic also reads alembic.ini and alembic/ from here.
WORKDIR /srv/backend
COPY backend/alembic.ini ./
COPY backend/alembic ./alembic
COPY backend/app ./app
USER gestoria
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/health', timeout=3)"]
# No --reload and no migration here: the schema is changed only by the deliberate
# `alembic upgrade head` step of the release procedure.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

# ---------------------------------------------------------------- web (Caddy + Angular build)
FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=frontend-build /build/dist/frontend/browser /srv
