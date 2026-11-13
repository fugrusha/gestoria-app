import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.categories import ExpenseCategory
from app.core.eu import vat_matches_country
from app.core.invoice_types import InvoiceType
from app.core.operations import OperationType
from app.schemas.asset import AssetFromExpense
from app.schemas.types import ProviderInvoiceNumber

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
    base_amount: Decimal
    iva_rate: Decimal = Decimal("21.00")
    deductible_percentage: Decimal = Decimal("100.00")
    operation_type: OperationType = OperationType.TAXABLE


class ExpenseCreate(ExpenseBase):
    # Amortization details of an asset created together with the gasto, as one operation.
    asset: AssetFromExpense | None = None

    @model_validator(mode="after")
    def vat_prefix_matches_country(self) -> "ExpenseCreate":
        if not vat_matches_country(self.provider_country, self.provider_tax_id):
            raise ValueError("provider_tax_id must start with the VAT prefix of provider_country")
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

    @model_validator(mode="after")
    def invoice_type_cannot_be_null(self) -> "ExpenseUpdate":
        # The column is NOT NULL: an explicit null would reach the database and fail with a 500.
        if "invoice_type" in self.model_fields_set and self.invoice_type is None:
            raise ValueError("invoice_type cannot be null")
        return self


class ExpenseRead(ExpenseBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    entity_id: uuid.UUID
    asset_id: uuid.UUID | None
    iva_amount: Decimal
    deductible_base_amount: Decimal
    total_amount: Decimal
