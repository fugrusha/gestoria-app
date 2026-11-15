import uuid
from datetime import date
from decimal import Decimal
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel


class LibroReviewReason(StrEnum):
    """Why an entry, or the entity, cannot be placed in the libro registro without the user's help."""

    MISSING_COUNTRY = "missing_country"
    MISSING_TAX_ID = "missing_tax_id"
    INVALID_TAX_ID = "invalid_tax_id"
    VAT_PREFIX_MISMATCH = "vat_prefix_mismatch"
    NUMBER_TOO_LONG = "number_too_long"
    TAX_ID_TOO_LONG = "tax_id_too_long"
    EXEMPT_CAUSE_UNKNOWN = "exempt_cause_unknown"
    SIMPLIFIED_WITH_IVA = "simplified_with_iva"
    SIMPLIFIED_OVER_LIMIT = "simplified_over_limit"
    ENTITY_ACTIVITY_MISSING = "entity_activity_missing"
    ENTITY_EPIGRAFE_INVALID = "entity_epigrafe_invalid"


class LibroReviewItem(BaseModel):
    """One entry (or the entity) and one reason; an entry with two problems appears twice."""

    kind: Literal["income", "expense", "entity"]
    # The income or gasto id, or the entity's own id.
    id: uuid.UUID
    # The invoice number of an income or gasto, when it has one.
    number: str | None
    # The client's or provider's name, or the entity's name.
    name: str
    # The entry's date; the entity has none.
    date: date | None
    reason: LibroReviewReason


class LibroRowCounts(BaseModel):
    ingresos: int
    gastos: int
    amortizaciones: int


class LibroRegistroPreview(BaseModel):
    period: str
    # Rows the file holds, computable income and deductible expense summed from those rows.
    filas: LibroRowCounts
    ingresos_computables: Decimal
    gastos_deducibles: Decimal
    # The same two figures as Modelo 130 computes them for the period, independently of the rows.
    modelo_130_ingresos_computables: Decimal
    modelo_130_gastos_deducibles: Decimal
    ready: bool
    revisar: list[LibroReviewItem]


class LibroRegistroBlocked(BaseModel):
    """Body of the 409 answering a file request while something cannot be placed."""

    detail: str
    revisar: list[LibroReviewItem]
