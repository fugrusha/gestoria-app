import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict

from app.core.categories import ExpenseCategory
from app.core.operations import OperationType
from app.schemas.asset import AssetFromExpense


class ExpenseBase(BaseModel):
    contact_id: uuid.UUID | None = None
    category: ExpenseCategory
    provider_name: str
    provider_tax_id: str | None = None
    description: str | None = None
    expense_date: date
    base_amount: Decimal
    iva_rate: Decimal = Decimal("21.00")
    deductible_percentage: Decimal = Decimal("100.00")
    operation_type: OperationType = OperationType.TAXABLE


class ExpenseCreate(ExpenseBase):
    # Amortization details of an asset created together with the gasto, as one operation.
    asset: AssetFromExpense | None = None


class ExpenseUpdate(BaseModel):
    contact_id: uuid.UUID | None = None
    category: ExpenseCategory | None = None
    provider_name: str | None = None
    provider_tax_id: str | None = None
    description: str | None = None
    expense_date: date | None = None
    base_amount: Decimal | None = None
    iva_rate: Decimal | None = None
    deductible_percentage: Decimal | None = None
    operation_type: OperationType | None = None


class ExpenseRead(ExpenseBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    entity_id: uuid.UUID
    asset_id: uuid.UUID | None
    iva_amount: Decimal
    deductible_base_amount: Decimal
    total_amount: Decimal
