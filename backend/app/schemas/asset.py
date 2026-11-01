import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.amortization import AmortizationMethod


class AssetBase(BaseModel):
    description: str
    acquisition_date: date
    annual_amortization_amount: Decimal = Field(ge=0)
    amortization_method: AmortizationMethod = AmortizationMethod.MONTHLY


class AssetCreate(AssetBase):
    # Left out only when `expense_id` is given: the cost is then the gasto's base, so a value that
    # differs from it is rejected by the endpoint.
    acquisition_cost: Decimal | None = Field(default=None, gt=0)
    expense_id: uuid.UUID | None = None

    @model_validator(mode="after")
    def cost_and_amortization(self) -> "AssetCreate":
        if self.acquisition_cost is None:
            if self.expense_id is None:
                raise ValueError("acquisition_cost is required when the asset has no expense_id")
        elif self.annual_amortization_amount > self.acquisition_cost:
            raise ValueError("annual_amortization_amount cannot exceed acquisition_cost")
        return self


class AssetFromExpense(BaseModel):
    """The asset created together with a gasto: its cost is the gasto's base."""

    description: str | None = None
    acquisition_date: date | None = None
    annual_amortization_amount: Decimal = Field(ge=0)
    amortization_method: AmortizationMethod = AmortizationMethod.MONTHLY


class AssetUpdate(BaseModel):
    description: str | None = None
    acquisition_date: date | None = None
    acquisition_cost: Decimal | None = Field(default=None, gt=0)
    annual_amortization_amount: Decimal | None = Field(default=None, ge=0)
    amortization_method: AmortizationMethod | None = None
    # Unlike every other field, null is meaningful here: it unlinks the asset from its gasto.
    expense_id: uuid.UUID | None = None

    @model_validator(mode="after")
    def no_explicit_nulls(self) -> "AssetUpdate":
        # Every field is optional to leave out, but none can be cleared, except the link.
        for field in self.model_fields_set - {"expense_id"}:
            if getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class AssetRead(AssetBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    entity_id: uuid.UUID
    acquisition_cost: Decimal
    expense_id: uuid.UUID | None
