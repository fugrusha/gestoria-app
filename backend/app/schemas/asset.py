import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.amortization import AmortizationMethod


class AssetBase(BaseModel):
    description: str
    acquisition_date: date
    acquisition_cost: Decimal = Field(gt=0)
    annual_amortization_amount: Decimal = Field(ge=0)
    amortization_method: AmortizationMethod = AmortizationMethod.MONTHLY


class AssetCreate(AssetBase):
    @model_validator(mode="after")
    def amortization_within_cost(self) -> "AssetCreate":
        if self.annual_amortization_amount > self.acquisition_cost:
            raise ValueError("annual_amortization_amount cannot exceed acquisition_cost")
        return self


class AssetUpdate(BaseModel):
    description: str | None = None
    acquisition_date: date | None = None
    acquisition_cost: Decimal | None = Field(default=None, gt=0)
    annual_amortization_amount: Decimal | None = Field(default=None, ge=0)
    amortization_method: AmortizationMethod | None = None

    @model_validator(mode="after")
    def no_explicit_nulls(self) -> "AssetUpdate":
        # Every field is optional to leave out, but none can be cleared.
        for field in self.model_fields_set:
            if getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class AssetRead(AssetBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    entity_id: uuid.UUID
