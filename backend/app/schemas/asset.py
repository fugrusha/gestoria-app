import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class AssetBase(BaseModel):
    description: str
    acquisition_date: date
    acquisition_cost: Decimal
    annual_amortization_amount: Decimal


class AssetCreate(AssetBase):
    pass


class AssetUpdate(BaseModel):
    description: str | None = None
    acquisition_date: date | None = None
    acquisition_cost: Decimal | None = None
    annual_amortization_amount: Decimal | None = None


class AssetRead(AssetBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    entity_id: uuid.UUID
