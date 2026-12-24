"""Detectors of an invoice the entity itself issued: never a gasto, so the draft is empty and says so.

Two layouts are known: the app's own invoice PDF (`app/services/invoice_pdf.py`: an `Issuer` box, then a `Client` box)
and the standard issued-invoice template (a header that reads the issuer's `CIF/NIE` and `VAT`, then the client's).
A document is claimed only when the ENTITY's tax id sits in the issuer's part, so the same layout issued by someone
else, or an invoice that names the entity as the client, is not an issued invoice and goes on to the other readers."""

import re

from app.core.expense_pdf import DraftDocumentKind, DraftWarningCode
from app.services.expense_pdf.common import squeeze
from app.services.expense_pdf.model import (
    ParsedDocument,
    ParsedWarning,
    RecognizerContext,
)
from app.services.expense_pdf.parsing import normalise_tax_id

_ISSUED_MESSAGE = "This is an invoice you issued, not a gasto; no field was filled."


def _is_entity(value: str, context: RecognizerContext) -> bool:
    return bool(value.strip()) and normalise_tax_id(value) == context.entity_tax_id


def _issued_document(recognizer_id: str) -> ParsedDocument:
    return ParsedDocument(
        recognizer_id,
        DraftDocumentKind.ISSUED_INVOICE,
        warnings=[ParsedWarning(DraftWarningCode.ISSUED_INVOICE, _ISSUED_MESSAGE)],
    )


class OwnInvoiceDetector:
    """The app's own PDF: `INVOICE`, an `Issuer <name>` box with `Tax ID` and `VAT no.` rows, a `Client <name>` box
    and an `Invoice no.` / `Date` table."""

    id = "issued_invoice_own_layout"

    _ISSUER = re.compile(r"^Issuer\b", re.M)
    _CLIENT = re.compile(r"^Client\b", re.M)
    _ROW = re.compile(r"^(?:Tax ID|VAT no\.)[ \t]+(?P<id>[^\n]+)$", re.M)
    _LAYOUT = re.compile(r"^Invoice no\.[ \t]+Date\b", re.M)

    def matches(self, text: str, context: RecognizerContext) -> bool:
        text = squeeze(text)
        if self._LAYOUT.search(text) is None:
            return False
        # The first `Issuer` and the first `Client` after it, each searched once (never a lazy span from every
        # `Issuer`, which a repeated line would make quadratic).
        start = self._ISSUER.search(text)
        if start is None:
            return False
        end = self._CLIENT.search(text, start.end())
        if end is None:
            return False
        box = text[start.start() : end.end()]
        return any(_is_entity(m.group("id"), context) for m in self._ROW.finditer(box))

    def parse(self, text: str, context: RecognizerContext) -> ParsedDocument:
        return _issued_document(self.id)


class TemplateInvoiceDetector:
    """The standard template: `NOMBRE EMPRESA <issuer> Nombre del Cliente <client>`, then one row
    `CIF/NIE: <id> VAT: <id> CIF/NIE: <id> VAT: <id>` whose first pair is the issuer's."""

    id = "issued_invoice_template"

    _OPENER = re.compile(r"NOMBRE[ \t]+EMPRESA\b", re.I)
    _CLOSER = re.compile(r"Nombre[ \t]+del[ \t]+Cliente", re.I)
    _LABEL = re.compile(r"(CIF/NIE|VAT)[ \t]*:", re.I)
    _CIF_LABEL = re.compile(r"CIF/NIE[ \t]*:", re.I)

    def matches(self, text: str, context: RecognizerContext) -> bool:
        text = squeeze(text)
        # The first opener and the first closer after it, each searched once.
        opener = self._OPENER.search(text)
        if opener is None or self._CLOSER.search(text, opener.end()) is None:
            return False
        row = next((line for line in text.split("\n") if self._CIF_LABEL.search(line)), None)
        if row is None:
            return False
        # Split the row at its labels; the issuer's values are those before the second `CIF/NIE`.
        parts = self._LABEL.split(row)
        seen_cif = 0
        for label, value in zip(parts[1::2], parts[2::2], strict=False):
            if label.upper() == "CIF/NIE":
                seen_cif += 1
                if seen_cif > 1:
                    break
            if _is_entity(value, context):
                return True
        return False

    def parse(self, text: str, context: RecognizerContext) -> ParsedDocument:
        return _issued_document(self.id)
