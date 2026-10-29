import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict

from app.core.operations import OperationType


class IncomeBase(BaseModel):
    invoice_number: str
    issue_date: date
    client_name: str
    client_tax_id: str | None = None
    description: str | None = None
    base_amount: Decimal
    iva_rate: Decimal = Decimal("21.00")
    irpf_withholding_rate: Decimal = Decimal("15.00")
    operation_type: OperationType = OperationType.TAXABLE


class IncomeCreate(IncomeBase):
    pass


class IncomeUpdate(BaseModel):
    invoice_number: str | None = None
    issue_date: date | None = None
    client_name: str | None = None
    client_tax_id: str | None = None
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
