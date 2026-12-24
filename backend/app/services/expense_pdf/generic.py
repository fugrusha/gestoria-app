"""The generic fallback: reads only what has an unambiguous label and never a provider name.

A field is filled when exactly one distinct value sits behind its labels; two different ones, or none, leave it
missing. The provider's tax id is read after a tax-id label and never is the entity's own. Amounts are read as a
labelled base, IVA and total triple, or as a single labelled total with its currency (design decision 5)."""

import re
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from app.core.expense_pdf import DraftDocumentKind, DraftFieldState
from app.core.invoice_types import InvoiceType
from app.services.expense_pdf.amounts import amount_fields
from app.services.expense_pdf.model import FieldValue, ParsedDocument, RecognizerContext
from app.services.expense_pdf.parsing import (
    AmountReading,
    normalise_tax_id,
    parse_date,
    read_amount,
)

GENERIC_ID = "generic"

_SYMBOLS = {"€": "EUR", "$": "USD", "US$": "USD", "£": "GBP", "¥": "JPY"}
_CODE = r"(?-i:EUR|USD|GBP|CHF|JPY|CAD|AUD|SEK|NOK|DKK|PLN|CZK|HUF|RON|BGN|CNY|MXN|BRL|INR)"
_SYMBOL = r"(?:US\$|[€$£¥])"
_CUR = rf"(?:{_CODE}|{_SYMBOL})"
# An amount on its own, with the currency before or after it.
# No lazy part and no two adjacent optional blank runs (a hostile line of spaces must stay linear): the number ends on
# a digit, so the blanks before the currency are not ambiguous with its own.
_AMOUNT_ONLY = re.compile(
    rf"[ \t:\-]*(?:(?P<pre>{_CUR})[ \t]*)?(?P<num>\d(?:[\d.,\u00a0\u202f ]*\d)?)(?:[ \t]*(?P<post>{_CUR}))?[ \t]*",
    re.I,
)
_MAX_REST = 80  # a labelled amount line is short; a longer remainder is never an amount
# A currency right after a label: `(EUR)`, `, USD`, ` €`. Alternatives, not two optional runs of blanks.
_LABEL_CURRENCY = rf"(?:(?:[ \t]*[(,][ \t]*|[ \t]+)(?P<lcur>{_CUR})\)?)?"

_TOTAL = re.compile(
    r"^[ \t]*(?:total(?:[ \t]+(?:factura|a[ \t]+pagar|due|amount|invoice|amount[ \t]+due|general))?"
    r"|amount[ \t]+due|importe[ \t]+total|invoice[ \t]+total|grand[ \t]+total)"
    rf"{_LABEL_CURRENCY}(?P<rest>[^\n]*)$",
    re.I | re.M,
)
_BASE = re.compile(
    r"^[ \t]*(?:base[ \t]+imponible|base|subtotal|net[ \t]+amount|amount[ \t]+before[ \t]+tax|importe[ \t]+neto)"
    rf"{_LABEL_CURRENCY}(?P<rest>[^\n]*)$",
    re.I | re.M,
)
_IVA = re.compile(
    r"^[ \t]*(?:IVA|I\.V\.A\.|VAT|Tax)"
    r"(?:(?:[ \t]*\([ \t]*|[ \t]*)(?P<rate>\d{1,2}(?:[.,]\d{1,2})?)[ \t]*%(?:[ \t]*\))?)?"
    rf"{_LABEL_CURRENCY}(?P<rest>[^\n]*)$",
    re.I | re.M,
)
_INVOICE_NUMBER = re.compile(
    r"^[ \t]*(?:invoice[ \t]*(?:number|no\.?|nr\.?|#)|n[úu]mero[ \t]+de[ \t]+factura"
    r"|n\.?[ \t]*[ºo°][ \t]*(?:de[ \t]+)?factura|factura(?:[ \t]*(?:n[úu]m(?:ero)?\.?|n\.?[ \t]*[ºo°]\.?|#))?)"
    r"[ \t]*(?:[:#\-][ \t]*)?(?P<n>[A-Za-z0-9][A-Za-z0-9/\-_.]{0,49})[ \t]*$",
    re.I | re.M,
)
_DATE = re.compile(
    r"^[ \t]*(?:fecha(?:[ \t]+de[ \t]+(?:emisi[óo]n|factura|expedici[óo]n))?|fecha[ \t]+factura"
    r"|date[ \t]+of[ \t]+issue|invoice[ \t]+date|issue[ \t]+date|date[ \t]+issued)"
    r"[ \t]*(?:[:\-][ \t]*)?(?P<rest>[^\n]*)$",
    re.I | re.M,
)
_TAX_ID = re.compile(
    r"(?<![A-Za-z])(?:NIF|CIF|NIE|N\.I\.F\.?|C\.I\.F\.?|Tax[ \t]*ID"
    r"|VAT(?:[ \t]*(?:No\.?|number|ID|reg(?:istration)?(?:[ \t]*(?:no\.?|number))?))?)"
    r"[ \t]*(?:[:.\-#][ \t]*)?(?P<id>(?-i:[A-Z]{2}[ \t]?)?[A-Za-z0-9][A-Za-z0-9.\-]{5,14})(?![A-Za-z0-9])",
    re.I,
)
# Currencies named in the text without an amount next to them, only used when the totals gave none.
_TEXT_CURRENCIES = (
    (re.compile(r"€|\bEUR\b"), "EUR"),
    (re.compile(r"\$|\bUSD\b"), "USD"),
    (re.compile(r"£|\bGBP\b"), "GBP"),
    (re.compile(r"\b(?:CHF|JPY|CAD|AUD|SEK|NOK|DKK|PLN|CZK|HUF|RON|BGN)\b"), "OTHER"),
)


@dataclass(frozen=True)
class _Printed:
    reading: AmountReading
    currency: str | None
    rate: Decimal | None = None


def _currency_of(token: str | None) -> str | None:
    return None if token is None else _SYMBOLS.get(token, token.upper())


def _printed_amounts(pattern: re.Pattern[str], text: str) -> list[_Printed]:
    found: list[_Printed] = []
    for match in pattern.finditer(text):
        rest = match.group("rest")
        if len(rest) > _MAX_REST:
            continue
        tail = _AMOUNT_ONLY.fullmatch(rest)
        if tail is None:
            continue
        reading = read_amount(tail.group("num"))
        if reading is None:
            continue
        currency = _currency_of(tail.group("pre") or tail.group("post") or match.group("lcur"))
        rate = None
        if "rate" in pattern.groupindex and match.group("rate"):
            rate = Decimal(match.group("rate").replace(",", ".")).quantize(Decimal("0.01"))
        found.append(_Printed(reading, currency, rate))
    return found


def _only(items: list[_Printed]) -> _Printed | None:
    """The one distinct printed amount, or None when there are none or several different ones."""
    distinct = {(i.reading.value, i.currency, i.rate) for i in items}
    return items[0] if len(distinct) == 1 else None


def _only_text(candidates: list[str]) -> str | None:
    distinct = set(candidates)
    return next(iter(distinct)) if len(distinct) == 1 else None


def _currency_code(text: str, printed: list[_Printed]) -> str | None:
    named = {p.currency for p in printed if p.currency}
    if len(named) == 1:
        return next(iter(named))
    if named:
        return None
    markers = {code for pattern, code in _TEXT_CURRENCIES if pattern.search(text)}
    return next(iter(markers)) if len(markers) == 1 else None


def _invoice_number(text: str) -> str | None:
    numbers = [m.group("n") for m in _INVOICE_NUMBER.finditer(text) if any(c.isdigit() for c in m.group("n"))]
    return _only_text(numbers)


def _invoice_date(text: str) -> date | None:
    dates = [parse_date(m.group("rest")) for m in _DATE.finditer(text)]
    only = _only_text([d.isoformat() for d in dates if d is not None])
    return None if only is None else date.fromisoformat(only)


def _provider_tax_id(text: str, context: RecognizerContext) -> str | None:
    candidates: dict[str, str] = {}
    for match in _TAX_ID.finditer(text):
        printed = re.sub(r"[ \t]", "", match.group("id")).upper()
        if not any(c.isdigit() for c in printed):
            continue
        normalised = normalise_tax_id(printed)
        if normalised == context.entity_tax_id:
            continue
        candidates.setdefault(normalised, printed)
    return next(iter(candidates.values())) if len(candidates) == 1 else None


class GenericRecognizer:
    id = GENERIC_ID

    def matches(self, text: str, context: RecognizerContext) -> bool:
        return True

    def parse(self, text: str, context: RecognizerContext) -> ParsedDocument:
        values: dict[str, FieldValue] = {}

        number = _invoice_number(text)
        if number is not None:
            values["invoice_number"] = FieldValue(number)
        issued = _invoice_date(text)
        if issued is not None:
            values["expense_date"] = FieldValue(issued)
        tax_id = _provider_tax_id(text, context)
        if tax_id is not None:
            values["provider_tax_id"] = FieldValue(tax_id)

        totals = _printed_amounts(_TOTAL, text)
        bases = _printed_amounts(_BASE, text)
        ivas = _printed_amounts(_IVA, text)
        total, base, iva = _only(totals), _only(bases), _only(ivas)
        # Only an amount with its own total is placed; an IVA line without a rate printed is allowed, a rate alone
        # is not an amount.
        printed = [p for p in (total, base, iva) if p is not None]
        currency = _currency_code(text, printed) if total is not None else None
        triple = total is not None and base is not None and iva is not None
        amounts, warnings = amount_fields(
            currency,
            base.reading if triple and base else None,
            iva.rate if triple and iva else None,
            iva.reading if triple and iva else None,
            total.reading if total else None,
        )
        values.update(amounts)

        found_anything = any(v.value is not None for v in values.values())
        kind = DraftDocumentKind.INVOICE if found_anything else DraftDocumentKind.UNKNOWN
        if kind is DraftDocumentKind.INVOICE:
            # Neither stated nor contradicted by the document: a full invoice is the ledger's own default.
            values["invoice_type"] = FieldValue(InvoiceType.F1, DraftFieldState.SUGGESTED)
        return ParsedDocument(GENERIC_ID, kind, values, warnings)
