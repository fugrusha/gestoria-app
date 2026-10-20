# Tech Stack

## Backend

- **Language/framework**: Python, FastAPI.
  - Chosen over Java/Spring Boot despite it being the author's strongest
    language: for a solo personal project, a single-language stack beats
    splitting core app and AI service across two runtimes, and the author
    explicitly wants broader Python experience.
  - Chosen over Go: LangChain's first-class support is Python (and JS); the
    Go port (`langchaingo`) is immature and would undercut the LangChain
    learning goal.
- **AI/RAG module**: LangChain (Python), living in the same FastAPI codebase
  as the core app — not a separate microservice. Used deliberately as the
  framework (not a thin hand-rolled wrapper) because learning LangChain
  itself is a stated goal.
- **LLM provider**: Claude API (Anthropic), for both:
  - the RAG assistant's generation step, and
  - direct structured-data extraction from invoice/receipt photos and PDFs
    (no separate OCR library/pipeline — Claude handles this directly).

## Frontend

- **Angular** SPA, a separate codebase/build from the FastAPI backend, which
  talks to it as a JSON API.

## Data

- **PostgreSQL** as the single database for both application data and RAG
  embeddings (via the `pgvector` extension) — one system, not two.
- Multi-tenant data model: strict per-user isolation (e.g. row-level
  security keyed by user), with each user able to hold multiple legal
  entities and switch between them. No data sharing across users.

## Ingestion

- **Telegram only** (not WhatsApp): free Bot API, no business verification
  or per-conversation costs, fast to iterate on.
- Photo/PDF sent to the bot → forwarded directly to the Claude API for
  structured field extraction → draft ledger entry for user confirmation.

## RAG corpus

- Small, hand-curated corpus to start: the autónomo-relevant sections of
  AEAT's Manual Práctico (IVA and Renta) and TGSS's alta/cotización pages.
  Deliberately narrow rather than a broad crawl, to keep retrieval quality
  legible while learning the mechanics.

## Hosting

- Small VPS (e.g. Hetzner) rather than a major cloud provider, to keep costs
  low for a personal project. (Lower-confidence choice — not strongly
  contested during design, open to revisiting.)

## Explicitly rejected

- **Java + Spring AI** for the AI assistant: Spring AI is not LangChain;
  using it would mean learning a different framework, not the one the
  author actually wants exposure to.
- **Two-service split** (Java/Spring Boot + Angular core, Python/LangChain
  AI microservice): dropped in favor of a single Python stack to avoid the
  operational overhead of two runtimes/deploys for a solo project.
- **Next.js / full JS-TS stack**: would drop the explicit "broader Python
  knowledge" goal; Claude handling PDF/image parsing removes one argument
  for Python (invoice OCR) but not others (RAG corpus ingestion tooling,
  LangChain-Python's deeper ecosystem, the stated learning goal itself).
- **Generic xlsx import into AEAT**: doesn't exist as a general mechanism.
  AEAT's Modelo 130/303/390/100 are filed via a web form of aggregated
  totals; the one real exception is the Pre303/Pre130 "Importar libro de
  registro" button, which requires AEAT's own normalized Excel schema, not
  an arbitrary file.
