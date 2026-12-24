"""From extracted text to the draft: the recognizer's reading, then the entity's contacto, then the precedence.

Per field the order is the document (`found`, or a `warning` on a value it printed), the matched contacto's default
(`suggested`), the recognizer's own knowledge (`suggested`), then `missing`. Category and deductible percentage come
from a contacto only. Nothing is written and no other service is called; the query is the entity's own contactos."""

from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.eu import vat_matches_country
from app.core.expense_pdf import (
    CONTACT_ONLY_FIELDS,
    DRAFT_FIELDS,
    DraftDocumentKind,
    DraftFieldState,
)
from app.models.contact import Contact
from app.models.entity import LegalEntity
from app.schemas.expense_import import (
    DraftFieldMark,
    DraftWarning,
    ExpenseDraft,
    ExpenseDraftFields,
    ExpenseDraftValues,
    strip_control_characters,
)
from app.services.expense_pdf.model import FieldValue, ParsedDocument, RecognizerContext
from app.services.expense_pdf.parsing import normalise_tax_id
from app.services.expense_pdf.registry import recognize

# Draft field -> the contacto attribute that holds its default.
_CONTACT_ATTRIBUTES = {
    "category": "default_category",
    "deductible_percentage": "default_deductible_percentage",
    "iva_rate": "default_iva_rate",
    "operation_type": "default_operation_type",
    "description": "default_description",
}


def match_contact(db: Session, entity: LegalEntity, document: ParsedDocument) -> Contact | None:
    """The one contacto of `entity` the provider is, or None for no match or several.

    By normalised tax id when the document prints a provider tax id; otherwise by the recognizer's fixed provider
    name, ignoring case. The query is scoped by `entity_id`, so no other entity's contacto can match."""
    contacts = db.scalars(select(Contact).where(Contact.entity_id == entity.id)).all()
    tax_id = document.values.get("provider_tax_id")
    if tax_id is not None and tax_id.value:
        wanted = normalise_tax_id(tax_id.value)
        matches = [c for c in contacts if c.tax_id and normalise_tax_id(c.tax_id) == wanted]
    elif document.fixed_provider_name:
        name = document.fixed_provider_name.casefold()
        matches = [c for c in contacts if c.name.casefold() == name]
    else:
        return None
    return matches[0] if len(matches) == 1 else None


def _typed(value: Any) -> Any:
    return strip_control_characters(value) if isinstance(value, str) else value


def resolve(document: ParsedDocument, contact: Contact | None) -> tuple[dict[str, Any], dict[str, DraftFieldMark]]:
    """Apply the precedence rule and return the typed values and one mark for every draft field."""
    values: dict[str, Any] = {}
    marks: dict[str, DraftFieldMark] = {}

    def put(name: str, value: Any, state: DraftFieldState) -> None:
        values[name] = _typed(value)
        marks[name] = DraftFieldMark(state=state)

    for name in DRAFT_FIELDS:
        entry: FieldValue | None = document.values.get(name)
        recognizer_suggestion = None
        if entry is not None and entry.value is not None:
            if entry.state in (DraftFieldState.FOUND, DraftFieldState.WARNING) and name not in CONTACT_ONLY_FIELDS:
                put(name, entry.value, entry.state)
                if entry.code is not None:
                    marks[name] = DraftFieldMark(state=entry.state, code=entry.code)
                continue
            if name not in CONTACT_ONLY_FIELDS:
                recognizer_suggestion = entry.value
        if name == "contact_id":
            if contact is not None:
                put(name, contact.id, DraftFieldState.SUGGESTED)
                continue
        elif contact is not None and name in _CONTACT_ATTRIBUTES:
            default = getattr(contact, _CONTACT_ATTRIBUTES[name])
            if default is not None:
                put(name, default, DraftFieldState.SUGGESTED)
                continue
        if recognizer_suggestion is not None:
            put(name, recognizer_suggestion, DraftFieldState.SUGGESTED)
        elif name in document.constants and name not in CONTACT_ONLY_FIELDS:
            put(name, document.constants[name], DraftFieldState.SUGGESTED)
        else:
            # A missing field can still say why (a currency that is not supported, a total with no base).
            code = entry.code if entry is not None else None
            marks[name] = DraftFieldMark(state=DraftFieldState.MISSING, code=code)
    # `ExpenseCreate` refuses an EU country other than Spain whose tax id lacks its VAT prefix (an `EU` OSS number
    # beside an `IE` constant, a marketplace address country): the country is the guess, so it goes and the tax id
    # stays, and Save does not fail on a draft the user has not touched.
    if not vat_matches_country(values.get("provider_country"), values.get("provider_tax_id")):
        values.pop("provider_country")
        marks["provider_country"] = DraftFieldMark(state=DraftFieldState.MISSING)
    return values, marks


def build_draft(db: Session, entity: LegalEntity, text: str) -> ExpenseDraft:
    """Read `text` as a gasto of `entity`. Reads the entity's contactos, writes nothing."""
    document = recognize(text, RecognizerContext(entity_tax_id=normalise_tax_id(entity.nif)))
    # An issued invoice carries no gasto values, so there is no provider to match.
    contact = None
    if document.document_kind is not DraftDocumentKind.ISSUED_INVOICE:
        contact = match_contact(db, entity, document)
    if document.document_kind is DraftDocumentKind.ISSUED_INVOICE:
        values, marks = {}, {name: DraftFieldMark(state=DraftFieldState.MISSING) for name in DRAFT_FIELDS}
    else:
        values, marks = resolve(document, contact)
    return ExpenseDraft(
        recognized=document.recognizer,
        document_kind=document.document_kind,
        values=ExpenseDraftValues(**values),
        fields=ExpenseDraftFields(**marks),
        warnings=[
            DraftWarning(
                code=w.code,
                message=strip_control_characters(w.message),
                fields=list(w.fields),
                total=None if w.total is None else w.total.quantize(Decimal("0.01")),
                currency=w.currency,
            )
            for w in document.warnings
        ],
    )
