import uuid

from pydantic import BaseModel, ConfigDict


class LegalEntityBase(BaseModel):
    name: str
    nif: str
    cnae_code: str | None = None
    iae_epigrafe: str | None = None
    iva_regime: str = "general"
    irpf_regime: str = "estimacion_directa_simplificada"


class LegalEntityCreate(LegalEntityBase):
    pass


class LegalEntityUpdate(BaseModel):
    name: str | None = None
    cnae_code: str | None = None
    iae_epigrafe: str | None = None
    iva_regime: str | None = None
    irpf_regime: str | None = None


class LegalEntityRead(LegalEntityBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    owner_id: uuid.UUID
