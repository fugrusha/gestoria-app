"""What a recognizer hands back, and the interface it implements.

A recognizer is a pure `parse(text, context) -> ParsedDocument` plus a `matches(text, context)` fingerprint; it never
touches the database, the PDF or the network. Contacto matching and the precedence of values happen afterwards in
`draft.py`, so a recognizer only states what the document says and what it knows of the provider."""

from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any, Protocol

from app.core.expense_pdf import DraftDocumentKind, DraftFieldState, DraftWarningCode


@dataclass(frozen=True)
class RecognizerContext:
    """What a recognizer may know of the entity: its tax id, normalised (`normalise_tax_id`), never the provider's."""

    entity_tax_id: str


@dataclass(frozen=True)
class FieldValue:
    """One field of a draft: a typed value (`str`, `Decimal`, `date`, or an enum member) with its state. A value of
    `None` is a field that is missing, optionally with the code of the warning that explains why."""

    value: Any
    state: DraftFieldState = DraftFieldState.FOUND
    code: DraftWarningCode | None = None


@dataclass(frozen=True)
class ParsedWarning:
    code: DraftWarningCode
    message: str
    fields: tuple[str, ...] = ()
    # The document's printed total and its ISO currency, on a warning about the total (None otherwise).
    total: Decimal | None = None
    currency: str | None = None


@dataclass
class ParsedDocument:
    recognizer: str | None
    document_kind: DraftDocumentKind
    # Field name (one of `DRAFT_FIELDS`) -> value. A field absent here is missing. `found` and `warning` values are
    # what the document says; a `suggested` value is the recognizer's own knowledge and loses to a matched contacto.
    values: dict[str, FieldValue] = field(default_factory=dict)
    warnings: list[ParsedWarning] = field(default_factory=list)
    # Fixed knowledge of the provider (`provider_name`, `provider_country`): used as `suggested` when nothing else
    # fills the field, and `provider_name` is how a contacto is matched when the document prints no tax id.
    constants: dict[str, Any] = field(default_factory=dict)

    @property
    def fixed_provider_name(self) -> str | None:
        return self.constants.get("provider_name")


class Recognizer(Protocol):
    """One layout. `id` is what the response names; `matches` is a fingerprint that is part of the provider's own
    identity (legal name, tax id, domain), never a phrase a customer's data could contain."""

    id: str

    def matches(self, text: str, context: RecognizerContext) -> bool: ...

    def parse(self, text: str, context: RecognizerContext) -> ParsedDocument: ...
