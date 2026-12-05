# Mission

## Problem

ContaSimple (the current tool for managing Spanish autónomo accounting) is slow,
buggy, expensive at the tiers needed, and gates automatic invoice-data
extraction behind a paid plan. This project replaces it for personal use, and
secondarily for a small circle of trusted friends, while serving as a hands-on
vehicle for learning AI integration, RAG, and LangChain, and for understanding
the mechanics of Spanish autónomo tax management.

## Who this is for

Invite-only. Individual B2B freelancers/autónomos (the author, CNAE 6210,
IVA régimen general, IRPF estimación directa simplificada, working with
companies in the EU and beyond) who want to manage invoices and gastos and
prepare the numbers needed for AEAT's quarterly and annual Modelos.

Not a public product. Each user's data, and each legal entity under a user,
is strictly isolated — no cross-user sharing, no shared "team" views.

## Core capabilities

1. **Ledger management** — track the three ledgers a Spanish autónomo under
   estimación directa must keep: Libro de Ingresos, Libro de Gastos, Libro de
   Bienes de Inversión. A user can switch between multiple legal entities.
2. **AEAT quarterly/annual support** — compute the totals needed for Modelo
   130 (IRPF), Modelo 303/390 (IVA) and Modelo 349 (EU operations, for services
   provided to and bought from EU businesses), laid out for manual entry into AEAT's
   Sede Electrónica, with a later upgrade to generate AEAT's own normalized
   Libro Registro Excel template for the Pre303/Pre130 import assistant.
3. **Frictionless capture** — send a photo or PDF of an invoice/receipt via
   Telegram; the data is extracted automatically and turned into a draft
   ledger entry for confirmation. A first step already exists in the web app:
   uploading a provider's PDF prefills a new gasto from its text layer, locally,
   for the user to review.
4. **AI assistant** — a RAG-based assistant, grounded in official AEAT and
   TGSS documentation, that answers questions about the user's own data and
   general tax/social-security topics. Strictly informational and
   citation-backed. It never gives prescriptive tax-optimization advice (e.g.
   "switch to an SL," "don't declare this") and always carries a disclaimer
   that it is not a substitute for a gestor.

## Explicit non-goals

- Not a replacement for professional tax advice or a gestor.
- Not a public, self-serve SaaS product — invite-only, friends and family.
- Not pursuing SII (Suministro Inmediato de Información) — that regime
  applies only to large businesses (>€6M turnover) and doesn't apply here.
- Not building VeriFactu-compliant certified invoicing software now — the
  mandate for autónomos doesn't land until 1 Jul 2027, and compliant tooling
  will likely be commonplace well before then.

## Learning goals

This is as much a learning project as a practical tool. Deliberate choices
favor learning depth over the shortest path to a feature:

- Build a real RAG pipeline with LangChain (Python) rather than a bare LLM
  API wrapper, even where a simpler approach would answer the same questions.
- Use the project to build working knowledge of Spanish autónomo tax
  mechanics (IRPF, IVA, AEAT filing flows) by implementing against the
  author's real regime.
