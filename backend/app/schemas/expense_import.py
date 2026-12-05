"""The draft gasto a PDF is read into, and the error body of the refusals.

`values` uses the `ExpenseCreate` field names and types, every one optional and money as decimal strings; `fields`
says what each one is (see `DraftFieldState`). Nothing here is stored."""

import unicodedata
import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, Field, field_validator

from app.core.categories import ExpenseCategory
from app.core.currencies import Currency
from app.core.expense_pdf import (
    DraftDocumentKind,
    DraftFieldState,
    DraftWarningCode,
    ExpensePdfErrorCode,
)
from app.core.invoice_types import InvoiceType
from app.core.operations import OperationType

COUNTRY_PATTERN = r"^[A-Z]{2}$"


def strip_control_characters(value: str) -> str:
    """No returned value may hold NUL or any other control character (line breaks and tabs of a description stay)."""
    return "".join(c for c in value if c in "\n\t" or unicodedata.category(c) not in ("Cc", "Cs"))


class ExpenseDraftValues(BaseModel):
    """The `ExpenseCreate` fields a draft can fill. No `asset`, no exchange rate fields and, for a foreign
    currency, no euro `base_amount`: the form looks the rate up and the backend derives the base on save."""

    contact_id: uuid.UUID | None = None
    category: ExpenseCategory | None = None
    provider_name: str | None = None
    provider_tax_id: str | None = None
    provider_country: str | None = Field(default=None, pattern=COUNTRY_PATTERN)
    invoice_number: str | None = None
    invoice_type: InvoiceType | None = None
    description: str | None = None
    expense_date: date | None = None
    currency: Currency | None = None
    original_amount: Decimal | None = None
    base_amount: Decimal | None = None
    iva_rate: Decimal | None = None
    operation_type: OperationType | None = None
    deductible_percentage: Decimal | None = None

    @field_validator("provider_name", "provider_tax_id", "invoice_number", "description")
    @classmethod
    def _no_control_characters(cls, value: str | None) -> str | None:
        return None if value is None else strip_control_characters(value)


class DraftFieldMark(BaseModel):
    state: DraftFieldState
    code: DraftWarningCode | None = None


class ExpenseDraftFields(BaseModel):
    """One mark per draft field, every key always present: a field with no value is `missing`."""

    contact_id: DraftFieldMark
    category: DraftFieldMark
    provider_name: DraftFieldMark
    provider_tax_id: DraftFieldMark
    provider_country: DraftFieldMark
    invoice_number: DraftFieldMark
    invoice_type: DraftFieldMark
    description: DraftFieldMark
    expense_date: DraftFieldMark
    currency: DraftFieldMark
    original_amount: DraftFieldMark
    base_amount: DraftFieldMark
    iva_rate: DraftFieldMark
    operation_type: DraftFieldMark
    deductible_percentage: DraftFieldMark


class DraftWarning(BaseModel):
    code: DraftWarningCode
    message: str
    fields: list[str] = Field(default_factory=list)
    # The document's printed total and its ISO currency (`EUR` or `USD`), on a warning about that total only.
    total: Decimal | None = None
    currency: str | None = None


class ExpenseDraft(BaseModel):
    recognized: str | None = None
    document_kind: DraftDocumentKind
    values: ExpenseDraftValues
    fields: ExpenseDraftFields
    warnings: list[DraftWarning] = Field(default_factory=list)


class ExpenseImportErrorDetail(BaseModel):
    code: ExpensePdfErrorCode
    message: str


class ExpenseImportRejected(BaseModel):
    """The body of a refusal: FastAPI wraps an `HTTPException`'s detail as `{"detail": ...}`."""

    detail: ExpenseImportErrorDetail
