# Cloudflare Workers AI for invoice and payslip extraction: what the docs say

Research note, written 2026-12-16. It records what was **read in Cloudflare's documentation** about using
Workers AI to turn invoice and payslip PDFs into structured JSON, in place of the per-provider recognizers in
`backend/app/services/expense_pdf/`. **Nothing here was run**: no API call was made, no document was sent,
and every accuracy figure is Cloudflare's own claim. Pricing and model lists change; the pages were
dated 2026-09 to 2026-12 when read.

Context: the archived `openspec/changes/archive/2026-12-05-add-expense-pdf-import/` design keeps all PDF text on
the server and builds the draft from regex recognizers. Using Cloudflare changes that (section 6).

## 1. Two ways to use Workers AI

| Route | Model | Fit |
|---|---|---|
| General LLM with JSON schema | Llama 4 Scout, Llama 3.2 11B Vision, Mistral Small 3.1, Kimi K2.6 | Image format and JSON-with-images are not documented; JSON compliance is not guaranteed |
| Extraction model | `@cf/cloudflare/clairic` (preview, published 2026-10-19) | Typed per-field answers, documented PDF and image input; the better fit |

## 2. General LLM route (not recommended)

Prices from <https://developers.cloudflare.com/workers-ai/platform/pricing/>, per million tokens:

| Model | Input | Output | Notes |
|---|---|---|---|
| `@cf/meta/llama-3.2-11b-vision-instruct` | $0.049 | $0.676 | Cheapest vision model |
| `@cf/meta/llama-4-scout-17b-16e-instruct` | $0.27 | $0.85 | Vision badge, 131k context, `response_format` json_schema, zero data retention |
| `@cf/mistralai/mistral-small-3.1-24b-instruct` | $0.351 | $0.555 | `guided_json` only, no Vision badge |
| `@cf/moonshotai/kimi-k2.6` | $0.95 | $4.00 | Needs Workers Paid or prepaid AI Gateway credits |

Estimate for 3,000 input and 400 output tokens per document: Llama 3.2 Vision about $0.0004, Scout about
$0.0012 (about 105 neurons), Kimi K2.6 about $0.0045.

**Not documented** (needs a test call): how to pass an image in a chat request, whether chat models take PDFs,
image size and count limits, whether JSON mode works together with an image. The JSON Mode page lists no
image-capable model, says compliance is not guaranteed, and says streaming is unsupported. The Gemma 3 12B
model page returned 404 although the pricing page lists it.

`toMarkdown` (PDF to text) exists and is "free for most format conversions"; the page does not say whether PDFs
are free. The repo already extracts text with `pypdf`, so it is not needed.

## 3. Clairic

Sources: <https://blog.cloudflare.com/clairic-extraction-model/>, the model page
<https://developers.cloudflare.com/workers-ai/models/clairic/>, its input and output schemas, and
<https://developers.cloudflare.com/workers-ai/concepts/extraction-models/>.

- **What it is:** an extraction model that generates no tokens; it answers every field in one parallel pass.
  **Preview**, "AS IS", and Cloudflare may stop providing it without refund. Open weights are promised "soon".
  Model id `@cf/cloudflare/clairic`; the request `model` is `"clairic"`, the response says `"clairic-27b"`.
- **Inputs:** `state` (text), `images` (PNG, JPEG, WebP), `documents` (PDF, base64 or data URL). 4 MiB per
  file, 32 pages and images combined, 16 MiB per request, encrypted PDFs rejected, no remote URLs. The blog
  says "up to four" images; the model page and schema say 32 and are authoritative. Context window 65,536
  tokens. `reference_date` anchors dates written without a year.
- **Field types:** `text`, `number` (`decimals` 0 to 6, `unit`, `minimum`, `maximum`, `integer`), `compute`,
  `date`, `time`, `datetime`, `duration`, `boolean`, `enum`, `object`, `list`, `estimate`, `forecast`. Every
  field takes `instructions` and `nullable`. `source_only` forces the answer to be printed in the input.
- **Output per field:** `value` (null when the input does not determine it), `confidence`, `p_null`, and for
  text a `span` (`[start, end]` offset into `state`). Typed answers add `guess`, the best candidate even when
  `value` is null. `truncated` is true when an answer is invalid or incomplete. `usage` reports `state_tokens`,
  `image_tokens`, `schema_tokens`, `input_tokens`, `passes`.

### Call

REST, the same pattern as any Workers AI model (also callable as `env.AI.run` from a Worker):

```
POST https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/run/@cf/cloudflare/clairic
Authorization: Bearer {API_TOKEN}      # token needs Workers AI Read and Edit

{ "model": "clairic",
  "state": "<pypdf text>",             # or "documents": [{"content_type": "application/pdf", "base64": "..."}]
  "fields": { "invoice_number": {"type": "text"},
              "total": {"type": "number", "decimals": 2, "source_only": true, "instructions": "..."} } }
```

### Cost

$0.24 per million input tokens, nothing for output. An image or PDF page costs (width/32) x (height/32) + 2
tokens. The state, media and field schema are billed again on every pass, and fields are split across passes
when they do not fit. The docs do not say how many passes a typical schema needs (their 6-field example used
3, with 655 input tokens). Assuming 3 passes on a 12-field invoice schema: about $0.002 per document from
`pypdf` text, about $0.004 for a two-page scanned PDF. The model page gives no neuron figure; the real `usage`
field from a test call will settle it.

### Limits and caveats (Cloudflare's own)

- Multi-step arithmetic is not reliable; extract printed values and compute in code.
- "Well-formed, not necessarily correct"; calibration is "measured, not guaranteed"; the docs recommend
  human review before consequential actions.
- **Supported languages are not listed** on any of the three pages. Spanish is unverified.
- Accuracy claims in the blog (TSA forecast, a damage-claim pipeline) are not about invoices.

## 4. Platform facts

- Workers AI is included in the Free and Paid plans: **$0.011 per 1,000 neurons, 10,000 neurons per day free**.
  Some models need Workers Paid or prepaid AI Gateway credits (Kimi K2.6 and K2.7, GLM 5.x, DeepSeek V4.x,
  Inkling 2); Clairic and Scout are not on that list.
- Rate limits: text generation 300 requests per minute; paid-only models 20 per minute; the page lists
  "System One models" at 500 per minute (Clairic is described as System One-style; not confirmed for it).
- An OpenAI-compatible endpoint exists at `.../ai/v1/chat/completions`; it is for chat models, not Clairic.
- **Privacy:** the Scout, Mistral and Clairic pages carry a "Zero data retention" badge. No page read says
  whether inputs are used for training.

## 5. Fit with the existing design

Clairic's output maps onto the draft contract's field states (`found`, `suggested`, `missing`):

| Clairic answer | Draft state |
|---|---|
| `value` null or high `p_null` | `missing` |
| value with `source_only` and a span | `found` |
| low `confidence` | `found` plus a warning |
| `enum` (currency, document kind) | constrained values, no free text |

Keep in code, unchanged: the base + IVA vs. total check (+-0.02), contacto matching, the review-before-save
flow, and the rule that category and deductible percentage are never filled from a document. What Clairic can
replace is the recognizer layer (`providers.py`, `marketplace.py`, `notices.py`, `generic.py`). Its 4 MiB file
limit is below the current 5 MiB upload cap.

## 6. Open decisions

1. **Privacy.** The import spec says nothing leaves the server. Sending text or PDFs to Cloudflare breaks that;
   payslips add salary, DNI and social security number. The spec would need rewriting. Self-hosting after the
   weights are released is a possible fix, but the model is 27B and needs a GPU.
2. **Fallback or replacement.** The lowest-risk start is Clairic as the fallback for documents with no
   recognizer, retiring recognizers one by one as it proves accurate. Keep it behind one function because it
   is a preview.
3. **Spanish and payslips.** Run a spike before any change: call Clairic with synthetic invoices (Spanish,
   English, mixed) and a payslip-style document, and record `usage.passes`, the token counts and the
   per-field confidences. Do not use the real PDFs in `ai-docs/invoice-examples/` without the owner's
   explicit approval; they carry real identifiers.
4. **Comparison with Claude** (PDF input, structured outputs) was not done; its price and limits were not
   researched here.
