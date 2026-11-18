import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.core.categories import IncomeCategory
from app.core.currencies import Currency, ExchangeRateSource
from app.core.eu import vat_matches_country
from app.core.operations import OperationType
from app.schemas.types import ExchangeRate, FreeText, OriginalAmount, PaymentIban

COUNTRY_PATTERN = r"^[A-Z]{2}$"

# Trimmed, so "260001 " and "260001" cannot both exist; blank is a 422. The limit matches the column.
InvoiceNumber = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]


class IncomeBase(BaseModel):
    contact_id: uuid.UUID | None = None
    invoice_number: InvoiceNumber
    issue_date: date
    client_name: str
    client_tax_id: str | None = None
    client_country: str | None = Field(default=None, pattern=COUNTRY_PATTERN)
    client_address: FreeText | None = None
    description: str | None = None
    iva_rate: Decimal = Decimal("21.00")
    irpf_withholding_rate: Decimal = Decimal("15.00")
    operation_type: OperationType = OperationType.TAXABLE
    category: IncomeCategory = IncomeCategory.A705
    notes: FreeText | None = None
    payment_iban: PaymentIban | None = None
    currency: Currency = Currency.EUR
    # Set for a foreign currency only, and then all four (see IncomeCreate).
    original_amount: OriginalAmount | None = None
    exchange_rate: ExchangeRate | None = None
    exchange_rate_date: date | None = None
    exchange_rate_source: ExchangeRateSource | None = None


class IncomeCreate(IncomeBase):
    # Typed for a euro income, derived by the endpoint for a foreign one (and refused when sent with it).
    base_amount: Decimal | None = None

    @model_validator(mode="after")
    def vat_prefix_matches_country(self) -> "IncomeCreate":
        if not vat_matches_country(self.client_country, self.client_tax_id):
            raise ValueError("client_tax_id must start with the VAT prefix of client_country")
        return self

    @model_validator(mode="after")
    def currency_fields_match_currency(self) -> "IncomeCreate":
        foreign = (self.original_amount, self.exchange_rate, self.exchange_rate_date, self.exchange_rate_source)
        if self.currency is Currency.EUR:
            if self.base_amount is None:
                raise ValueError("base_amount is required for an income in EUR")
            if any(value is not None for value in foreign):
                raise ValueError("an income in EUR has no original amount, exchange rate, rate date or rate source")
        else:
            if any(value is None for value in foreign):
                raise ValueError(
                    f"an income in {self.currency} needs original_amount, exchange_rate, exchange_rate_date "
                    "and exchange_rate_source"
                )
            if self.base_amount is not None:
                raise ValueError(f"base_amount is derived for an income in {self.currency}, do not send it")
        return self


class IncomeUpdate(BaseModel):
    contact_id: uuid.UUID | None = None
    invoice_number: InvoiceNumber | None = None
    issue_date: date | None = None
    client_name: str | None = None
    client_tax_id: str | None = None
    client_country: str | None = Field(default=None, pattern=COUNTRY_PATTERN)
    client_address: FreeText | None = None
    description: str | None = None
    base_amount: Decimal | None = None
    iva_rate: Decimal | None = None
    irpf_withholding_rate: Decimal | None = None
    operation_type: OperationType | None = None
    category: IncomeCategory | None = None
    notes: FreeText | None = None
    payment_iban: PaymentIban | None = None
    # Judged on the merged values by the endpoint, which needs the stored income.
    currency: Currency | None = None
    original_amount: OriginalAmount | None = None
    exchange_rate: ExchangeRate | None = None
    exchange_rate_date: date | None = None
    exchange_rate_source: ExchangeRateSource | None = None

    @model_validator(mode="after")
    def not_null_fields_cannot_be_null(self) -> "IncomeUpdate":
        # The columns are NOT NULL: an explicit null would reach the database and fail with a 500.
        if "invoice_number" in self.model_fields_set and self.invoice_number is None:
            raise ValueError("invoice_number cannot be null")
        if "category" in self.model_fields_set and self.category is None:
            raise ValueError("category cannot be null")
        if "currency" in self.model_fields_set and self.currency is None:
            raise ValueError("currency cannot be null")
        if "base_amount" in self.model_fields_set and self.base_amount is None:
            raise ValueError("base_amount cannot be null")
        return self


class IncomeRead(IncomeBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    entity_id: uuid.UUID
    # Euros whatever the currency; what every report reads.
    base_amount: Decimal
    iva_amount: Decimal
    irpf_withholding_amount: Decimal
    total_amount: Decimal
    # Read only: set by POST .../issue, never accepted on create or update.
    issued_at: datetime | None = None


class NextInvoiceNumber(BaseModel):
    invoice_number: str
