import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.eu import vat_matches_country
from app.core.operations import OperationType

COUNTRY_PATTERN = r"^[A-Z]{2}$"


class IncomeBase(BaseModel):
    contact_id: uuid.UUID | None = None
    invoice_number: str
    issue_date: date
    client_name: str
    client_tax_id: str | None = None
    client_country: str | None = Field(default=None, pattern=COUNTRY_PATTERN)
    description: str | None = None
    base_amount: Decimal
    iva_rate: Decimal = Decimal("21.00")
    irpf_withholding_rate: Decimal = Decimal("15.00")
    operation_type: OperationType = OperationType.TAXABLE


class IncomeCreate(IncomeBase):
    @model_validator(mode="after")
    def vat_prefix_matches_country(self) -> "IncomeCreate":
        if not vat_matches_country(self.client_country, self.client_tax_id):
            raise ValueError("client_tax_id must start with the VAT prefix of client_country")
        return self


class IncomeUpdate(BaseModel):
    contact_id: uuid.UUID | None = None
    invoice_number: str | None = None
    issue_date: date | None = None
    client_name: str | None = None
    client_tax_id: str | None = None
    client_country: str | None = Field(default=None, pattern=COUNTRY_PATTERN)
    description: str | None = None
    base_amount: Decimal | None = None
    iva_rate: Decimal | None = None
    irpf_withholding_rate: Decimal | None = None
    operation_type: OperationType | None = None


class IncomeRead(IncomeBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    entity_id: uuid.UUID
    iva_amount: Decimal
    irpf_withholding_amount: Decimal
    total_amount: Decimal
