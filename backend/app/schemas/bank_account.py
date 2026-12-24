import uuid
from typing import Annotated

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    StringConstraints,
    model_validator,
)

from app.core.iban import is_valid_iban, normalise_iban

# Trimmed, blank stored as null, at most the column's 100 characters (a 422, not a database error on Postgres).
Label = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=100), AfterValidator(lambda value: value or None)
]


def _normalise(value: object) -> object:
    return normalise_iban(value) if isinstance(value, str) else value


def _checked(value: str) -> str:
    if not is_valid_iban(value):
        raise ValueError("iban is not a valid IBAN")
    return value


# On create the IBAN is normalised and fully checked. On update it is only normalised here: the endpoint checks it
# when it differs from the stored one, so an account carried over from the entity's old free-text IBAN can still be
# renamed even if its checksum fails.
NewIban = Annotated[str, BeforeValidator(_normalise), StringConstraints(min_length=1), AfterValidator(_checked)]
EditedIban = Annotated[str, BeforeValidator(_normalise), StringConstraints(min_length=1, max_length=34)]


class BankAccountCreate(BaseModel):
    iban: NewIban
    label: Label | None = None


class BankAccountUpdate(BaseModel):
    iban: EditedIban | None = None
    label: Label | None = None

    @model_validator(mode="after")
    def iban_cannot_be_null(self) -> "BankAccountUpdate":
        # The column is NOT NULL: an explicit null would reach the database and fail with a 500. Omitting the
        # field leaves it alone; for the label null means "clear".
        if "iban" in self.model_fields_set and self.iban is None:
            raise ValueError("iban cannot be null")
        return self


class BankAccountRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    entity_id: uuid.UUID
    iban: str
    label: str | None = None
