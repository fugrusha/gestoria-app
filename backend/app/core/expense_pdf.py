"""Limits and vocabularies of the gasto PDF import (`openspec/changes/add-expense-pdf-import/`).

Pure data: the reader, the recognizers and the response schemas all import from here, so the enum value lists the
frontend gets in `schema.ts` have one definition."""

from enum import StrEnum

MAX_BYTES = 5 * 1024 * 1024
MAX_PAGES = 10
# Bounds the regex work on a hostile file: pages are read until this many characters are held, then the text is cut.
MAX_TEXT_CHARS = 100_000


class DraftFieldState(StrEnum):
    """What the draft knows about one field: `found` was read from the document, `suggested` comes from a matched
    contacto or fixed knowledge of the provider, `missing` has nothing to fill, `warning` is a value (or its absence)
    the user must check."""

    FOUND = "found"
    SUGGESTED = "suggested"
    MISSING = "missing"
    WARNING = "warning"


class DraftDocumentKind(StrEnum):
    INVOICE = "invoice"
    NOTICE = "notice"
    ISSUED_INVOICE = "issued_invoice"
    UNKNOWN = "unknown"


class DraftWarningCode(StrEnum):
    """Stable codes of the draft's warnings; the client translates by code, the English message is a fallback."""

    AMOUNTS_DO_NOT_ADD_UP = "amounts_do_not_add_up"
    ISSUED_INVOICE = "issued_invoice"
    NOT_AN_INVOICE = "not_an_invoice"
    UNSUPPORTED_CURRENCY = "unsupported_currency"
    AMBIGUOUS_AMOUNT = "ambiguous_amount"
    TOTAL_ONLY = "total_only"


class ExpensePdfErrorCode(StrEnum):
    NOT_A_PDF = "not_a_pdf"
    TOO_LARGE = "too_large"
    TOO_MANY_PAGES = "too_many_pages"
    NO_TEXT = "no_text"
    UNREADABLE = "unreadable"


# The `ExpenseCreate` fields a draft can carry, in the form's order. `asset`, `exchange_rate*` and the euro base of a
# foreign gasto are never part of a draft.
DRAFT_FIELDS = (
    "contact_id",
    "category",
    "provider_name",
    "provider_tax_id",
    "provider_country",
    "invoice_number",
    "invoice_type",
    "description",
    "expense_date",
    "currency",
    "original_amount",
    "base_amount",
    "iva_rate",
    "operation_type",
    "deductible_percentage",
)

# Never set from a document or a recognizer, only by a matched contacto.
CONTACT_ONLY_FIELDS = frozenset({"category", "deductible_percentage"})
