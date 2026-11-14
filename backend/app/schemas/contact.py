import uuid
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.core.categories import ExpenseCategory, IncomeCategory
from app.core.eu import vat_matches_country
from app.core.operations import OperationType
from app.schemas.types import FreeText

COUNTRY_PATTERN = r"^[A-Z]{2}$"

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
Percentage = Annotated[Decimal, Field(ge=0, le=100)]


class ContactBase(BaseModel):
    name: Name
    tax_id: str | None = None
    country: str | None = Field(default=None, pattern=COUNTRY_PATTERN)
    address: FreeText | None = None
    default_iva_rate: Percentage | None = None
    default_operation_type: OperationType | None = None
    default_irpf_rate: Percentage | None = None
    default_description: str | None = None
    default_category: ExpenseCategory | None = None
    default_income_category: IncomeCategory | None = None
    default_deductible_percentage: Percentage | None = None


class ContactCreate(ContactBase):
    @model_validator(mode="after")
    def vat_prefix_matches_country(self) -> "ContactCreate":
        if not vat_matches_country(self.country, self.tax_id):
            raise ValueError("tax_id must start with the VAT prefix of country")
        return self


class ContactUpdate(BaseModel):
    name: Name | None = None
    tax_id: str | None = None
    country: str | None = Field(default=None, pattern=COUNTRY_PATTERN)
    address: FreeText | None = None
    default_iva_rate: Percentage | None = None
    default_operation_type: OperationType | None = None
    default_irpf_rate: Percentage | None = None
    default_description: str | None = None
    default_category: ExpenseCategory | None = None
    default_income_category: IncomeCategory | None = None
    default_deductible_percentage: Percentage | None = None

    @model_validator(mode="after")
    def name_cannot_be_null(self) -> "ContactUpdate":
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("name cannot be null")
        return self


class ContactRead(ContactBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    entity_id: uuid.UUID
    income_count: int
    expense_count: int
