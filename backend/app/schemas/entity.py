import uuid
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints, model_validator

from app.schemas.types import ActivityField

# Optional invoice details are stored trimmed (the address keeps its inner line breaks). The limits match the
# columns, so an oversize value is a 422 rather than a database error on Postgres.
Address = Annotated[str, StringConstraints(strip_whitespace=True)]
Email = Annotated[str, StringConstraints(strip_whitespace=True, max_length=255)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, max_length=32)]
Iban = Annotated[str, StringConstraints(strip_whitespace=True, max_length=34)]


class LegalEntityBase(BaseModel):
    name: str
    nif: str
    cnae_code: str | None = None
    iae_epigrafe: str | None = None
    activity_code: ActivityField | None = None
    activity_type: ActivityField | None = None
    address: Address | None = None
    email: Email | None = None
    phone: Phone | None = None
    iban: Iban | None = None
    iva_regime: str = "general"
    irpf_regime: str = "estimacion_directa_simplificada"


class LegalEntityCreate(LegalEntityBase):
    pass


class LegalEntityUpdate(BaseModel):
    name: str | None = None
    nif: str | None = None
    cnae_code: str | None = None
    iae_epigrafe: str | None = None
    activity_code: ActivityField | None = None
    activity_type: ActivityField | None = None
    address: Address | None = None
    email: Email | None = None
    phone: Phone | None = None
    iban: Iban | None = None
    iva_regime: str | None = None
    irpf_regime: str | None = None

    @model_validator(mode="after")
    def required_fields_cannot_be_null(self) -> "LegalEntityUpdate":
        # The columns are NOT NULL: an explicit null would reach the database and fail with a 500. Omitting the
        # field leaves it alone; for the optional fields null means "clear".
        for field in ("name", "nif"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class LegalEntityRead(LegalEntityBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    owner_id: uuid.UUID


class LegalEntitySummary(BaseModel):
    income_count: int
    expense_count: int
    asset_count: int
    contact_count: int
