import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.categories import ExpenseCategory
from app.core.currencies import (
    FOREIGN_FIELDS,
    Currency,
    ExchangeRateSource,
    validate_currency_snapshot,
)
from app.core.eu import vat_matches_country
from app.core.invoice_types import InvoiceType
from app.core.operations import OperationType
from app.schemas.asset import AssetFromExpense
from app.schemas.types import ExchangeRate, OriginalAmount, ProviderInvoiceNumber

COUNTRY_PATTERN = r"^[A-Z]{2}$"


class ExpenseBase(BaseModel):
    contact_id: uuid.UUID | None = None
    category: ExpenseCategory
    provider_name: str
    provider_tax_id: str | None = None
    provider_country: str | None = Field(default=None, pattern=COUNTRY_PATTERN)
    invoice_number: ProviderInvoiceNumber | None = None
    invoice_type: InvoiceType = InvoiceType.F1
    description: str | None = None
    expense_date: date
    iva_rate: Decimal = Decimal("21.00")
    deductible_percentage: Decimal = Decimal("100.00")
    operation_type: OperationType = OperationType.TAXABLE
    currency: Currency = Currency.EUR
    original_amount: OriginalAmount | None = None
    exchange_rate: ExchangeRate | None = None
    exchange_rate_date: date | None = None
    exchange_rate_source: ExchangeRateSource | None = None


class ExpenseCreate(ExpenseBase):
    # Required for EUR; omitted for USD, whose base the endpoint derives.
    base_amount: Decimal | None = None
    # Amortization details of an asset created together with the gasto, as one operation.
    asset: AssetFromExpense | None = None

    @model_validator(mode="after")
    def vat_prefix_matches_country(self) -> "ExpenseCreate":
        if not vat_matches_country(self.provider_country, self.provider_tax_id):
            raise ValueError("provider_tax_id must start with the VAT prefix of provider_country")
        return self

    @model_validator(mode="after")
    def currency_fields_match_currency(self) -> "ExpenseCreate":
        if "base_amount" in self.model_fields_set and self.base_amount is None:
            raise ValueError("base_amount cannot be null")
        validate_currency_snapshot(
            self.currency,
            self.base_amount,
            tuple(getattr(self, field) for field in FOREIGN_FIELDS),
            resource="expense",
        )
        return self


class ExpenseUpdate(BaseModel):
    contact_id: uuid.UUID | None = None
    category: ExpenseCategory | None = None
    provider_name: str | None = None
    provider_tax_id: str | None = None
    provider_country: str | None = Field(default=None, pattern=COUNTRY_PATTERN)
    invoice_number: ProviderInvoiceNumber | None = None
    invoice_type: InvoiceType | None = None
    description: str | None = None
    expense_date: date | None = None
    base_amount: Decimal | None = None
    iva_rate: Decimal | None = None
    deductible_percentage: Decimal | None = None
    operation_type: OperationType | None = None
    currency: Currency | None = None
    original_amount: OriginalAmount | None = None
    exchange_rate: ExchangeRate | None = None
    exchange_rate_date: date | None = None
    exchange_rate_source: ExchangeRateSource | None = None

    @model_validator(mode="after")
    def not_null_fields_cannot_be_null(self) -> "ExpenseUpdate":
        # The column is NOT NULL: an explicit null would reach the database and fail with a 500.
        for field in ("invoice_type", "currency", "base_amount"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class ExpenseRead(ExpenseBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    entity_id: uuid.UUID
    base_amount: Decimal
    asset_id: uuid.UUID | None
    iva_amount: Decimal
    deductible_base_amount: Decimal
    total_amount: Decimal
