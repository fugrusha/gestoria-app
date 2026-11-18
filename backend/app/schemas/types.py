from typing import Annotated

from pydantic import AfterValidator, BeforeValidator, StringConstraints

from app.core.iban import normalise_iban


def _blank_is_none(value: str) -> str | None:
    return value or None


def _normalise_iban_input(value: object) -> object:
    return normalise_iban(value) if isinstance(value, str) else value


# Free text kept with its inner line breaks, stored trimmed. Text that is empty once trimmed is stored as null,
# so "nothing" has one representation and the PDF has nothing to print.
FreeText = Annotated[str, StringConstraints(strip_whitespace=True), AfterValidator(_blank_is_none)]

# Short optional text with the same trim-and-null rule. The limit is checked after trimming and matches the column,
# so an oversize value is a 422 rather than a database error on Postgres.
ProviderInvoiceNumber = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=50), AfterValidator(_blank_is_none)
]
ActivityField = Annotated[str, StringConstraints(strip_whitespace=True, max_length=5), AfterValidator(_blank_is_none)]

# The IBAN an income asks to be paid into: stored compact and upper case, blank is null, at most 34 characters after
# normalising. No checksum here: the value was copied from an account (or from a legacy entity IBAN) and must not
# turn an unrelated edit into a 422. The checksum belongs to the account itself.
PaymentIban = Annotated[
    str,
    BeforeValidator(_normalise_iban_input),
    StringConstraints(max_length=34),
    AfterValidator(_blank_is_none),
]
