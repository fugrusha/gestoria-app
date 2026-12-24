"""Shared pieces of the provider, marketplace and notice recognizers.

A layout recognizer is a `LayoutRecognizer`: a fingerprint (a pattern that is part of the provider's own identity)
and a `read` that turns the squeezed text into a `ParsedDocument`. Every `read` helper here answers `None` for a
label that is not there, so a changed layout leaves fields missing and never takes a neighbouring value."""

import re
from collections.abc import Iterable
from datetime import date
from decimal import Decimal

from app.core.expense_pdf import DraftDocumentKind, DraftFieldState, DraftWarningCode
from app.core.invoice_types import InvoiceType
from app.core.operations import OperationType
from app.services.expense_pdf.amounts import amount_fields
from app.services.expense_pdf.model import (
    FieldValue,
    ParsedDocument,
    ParsedWarning,
    RecognizerContext,
)
from app.services.expense_pdf.parsing import (
    AmountReading,
    find_date,
    normalise_tax_id,
    parse_date,
    read_amount,
)

SYMBOL_CODES = {"€": "EUR", "$": "USD", "US$": "USD", "£": "GBP"}
# An amount token: digits with `.`/`,` separators, or groups of three after single spaces (`10 375,80`). Every part is
# bounded (at most ten integer digits fit the ledger anyway) and it cannot start inside a longer number, so a hostile
# line of digits and spaces cannot make a match quadratic; two amounts separated by a space (`114,88 24,12`) stay two
# tokens because a space only groups exactly three digits.
AMOUNT = r"(?<!\d)(?:\d{1,3}(?: \d{3}){1,3}(?:[.,]\d{1,2})?(?!\d)|\d{1,12}(?:[.,]\d{1,12}){0,4})"
CURRENCY_SYMBOL = r"(?:US\$|[€$£])"

_MAX_DATE_TEXT = 100
_REVERSE_CHARGE =re.compile(r"reverse[ \t]+charge[ \t]+(?:applies|basis)", re.I)


def squeeze(text: str) -> str:
    """No-break spaces become spaces and the full-width colon an ordinary one, so labels match one way."""
    return text.replace(" ", " ").replace(" ", " ").replace("：", ":")


def compact(value: str) -> str:
    """Runs of whitespace (a wrapped or double-spaced name) become one space."""
    return " ".join(value.split())


def clean_tax_id(raw: str) -> str:
    """A tax id as stored: upper case, no spaces, dots or hyphens (the country prefix stays as printed)."""
    return re.sub(r"[\s.\-]", "", raw).upper()


def provider_tax_id(candidates: Iterable[str | None], context: RecognizerContext) -> str | None:
    """The first printed tax id that is not the entity's own (with or without its prefix, spaces and hyphens)."""
    for candidate in candidates:
        if candidate and normalise_tax_id(candidate) != context.entity_tax_id:
            return clean_tax_id(candidate)
    return None


def amount_of(text: str | None) -> AmountReading | None:
    return None if text is None else read_amount(text)


def rate_of(text: str | None) -> Decimal | None:
    """A printed IVA rate (`21`, `21.00`, `21,5`) with two decimals, or None."""
    if not text:
        return None
    try:
        return Decimal(text.replace(",", ".")).quantize(Decimal("0.01"))
    except ArithmeticError:
        return None


def date_of(text: str | None) -> date | None:
    """A date that is the whole value, or the first date inside a longer labelled line."""
    if not text:
        return None
    text = text[:_MAX_DATE_TEXT]  # a printed date is short; bounds the unanchored search on a hostile line
    return parse_date(text) or find_date(text)


def group(pattern: re.Pattern[str], text: str, name: str) -> str | None:
    match = pattern.search(text)
    return None if match is None else match.group(name)


def currency_code(symbol_or_code: str | None) -> str | None:
    if not symbol_or_code:
        return None
    return SYMBOL_CODES.get(symbol_or_code, symbol_or_code.upper())


def reverse_charge_printed(text: str) -> bool:
    """`Reverse charge applies` and `... on reverse charge basis`, the two wordings of the samples."""
    return _REVERSE_CHARGE.search(text) is not None


def invoice_document(
    recognizer_id: str,
    constants: dict[str, str],
    context: RecognizerContext,
    *,
    number: str | None = None,
    issued: date | None = None,
    currency: str | None = None,
    base: AmountReading | None = None,
    iva_rate: Decimal | None = None,
    iva_amount: AmountReading | None = None,
    total: AmountReading | None = None,
    tax_id: str | None = None,
    reverse_charge: bool = False,
    extra: dict[str, FieldValue] | None = None,
) -> ParsedDocument:
    """A received invoice from what a layout printed. Nothing is derived except that a printed 0 % rate means a
    zero IVA amount, which a layout that prints no IVA line for a zero rate needs for its check to run."""
    values: dict[str, FieldValue] = dict(extra or {})
    if number:
        values["invoice_number"] = FieldValue(number)
    if issued is not None:
        values["expense_date"] = FieldValue(issued)
    own_tax_id = provider_tax_id([tax_id], context)
    if own_tax_id:
        values["provider_tax_id"] = FieldValue(own_tax_id)
    if reverse_charge:
        values["operation_type"] = FieldValue(OperationType.REVERSE_CHARGE)
    if iva_rate == 0 and iva_amount is None and base is not None:
        iva_amount = AmountReading(Decimal("0.00"))
    amounts, warnings = amount_fields(currency, base, iva_rate, iva_amount, total)
    values.update(amounts)
    # The layout does not say "simplified", and a full invoice is the ledger's own default: suggested, not found.
    values["invoice_type"] = FieldValue(InvoiceType.F1, DraftFieldState.SUGGESTED)
    return ParsedDocument(recognizer_id, DraftDocumentKind.INVOICE, values, warnings, dict(constants))


class LayoutRecognizer:
    """One layout: `fingerprint` is searched in the text and `read` parses the squeezed text."""

    id: str
    constants: dict[str, str]
    fingerprint: re.Pattern[str]
    # A provider recognizer sets this to the pattern that matches the provider's legal name as printed: the name is
    # then a `found` value (the constant stays, so a contacto can still be matched by the fixed name).
    name_pattern: re.Pattern[str] | None = None

    def matches(self, text: str, context: RecognizerContext) -> bool:
        return self.fingerprint.search(text) is not None

    def parse(self, text: str, context: RecognizerContext) -> ParsedDocument:
        document = self.read(squeeze(text), context)
        if self.name_pattern is not None:
            printed = self.name_pattern.search(text)
            if printed is not None and compact(printed.group(0)):
                document.values["provider_name"] = FieldValue(compact(printed.group(0)))
        return document

    def read(self, text: str, context: RecognizerContext) -> ParsedDocument:
        raise NotImplementedError


def not_an_invoice(*fields: str, total: Decimal | None = None, currency: str | None = None) -> ParsedWarning:
    return ParsedWarning(
        DraftWarningCode.NOT_AN_INVOICE,
        "This document is a payment notice or a bank advice, not an invoice; check that it justifies the expense.",
        tuple(fields),
        total,
        currency,
    )
