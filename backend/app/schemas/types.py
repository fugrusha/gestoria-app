from typing import Annotated

from pydantic import AfterValidator, StringConstraints


def _blank_is_none(value: str) -> str | None:
    return value or None


# Free text kept with its inner line breaks, stored trimmed. Text that is empty once trimmed is stored as null,
# so "nothing" has one representation and the PDF has nothing to print.
FreeText = Annotated[str, StringConstraints(strip_whitespace=True), AfterValidator(_blank_is_none)]

# Short optional text with the same trim-and-null rule. The limit is checked after trimming and matches the column,
# so an oversize value is a 422 rather than a database error on Postgres.
ProviderInvoiceNumber = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=50), AfterValidator(_blank_is_none)
]
ActivityField = Annotated[str, StringConstraints(strip_whitespace=True, max_length=5), AfterValidator(_blank_is_none)]
