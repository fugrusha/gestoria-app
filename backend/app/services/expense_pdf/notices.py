"""Notice recognizers: a payment notice (an insurer's receipt) and a bank advice of a direct debit (a Seguridad Social
cuota). Neither is an invoice, so a draft holds only the provider, a date and the total:

- no invoice number, and no base: the total is never turned into a base (`total_only` says so), because a notice's
  total is not an invoice's base;
- the IVA rate is suggested 0 and the `not_an_invoice` warning is always present;
- the provider is the fixed name of the layout, which is how the contacto is matched. A bank advice's own bank (its
  name and tax id are the most prominent on the page) is never the provider, and no tax id is read from it."""

import re
from datetime import date
from decimal import Decimal

from app.core.expense_pdf import DraftDocumentKind, DraftFieldState
from app.core.operations import OperationType
from app.services.expense_pdf.amounts import amount_fields
from app.services.expense_pdf.common import (
    AMOUNT,
    LayoutRecognizer,
    amount_of,
    date_of,
    not_an_invoice,
)
from app.services.expense_pdf.model import FieldValue, ParsedDocument, RecognizerContext
from app.services.expense_pdf.parsing import AmountReading


def _notice(
    recognizer_id: str,
    constants: dict[str, str],
    *,
    issued: date | None,
    issued_state: DraftFieldState,
    currency: str | None,
    total: AmountReading | None,
    operation: OperationType,
) -> ParsedDocument:
    values: dict[str, FieldValue] = {}
    if issued is not None:
        values["expense_date"] = FieldValue(issued, issued_state)
    amounts, warnings = amount_fields(currency, None, None, None, total)
    values.update(amounts)
    values["iva_rate"] = FieldValue(Decimal("0.00"), DraftFieldState.SUGGESTED)
    notice = not_an_invoice(
        total=None if total is None else total.value,
        currency=currency if total is not None and currency in ("EUR", "USD") else None,
    )
    return ParsedDocument(
        recognizer_id, DraftDocumentKind.NOTICE, values, [notice, *warnings], {**constants, "operation_type": operation}
    )


def _the_one(readings: list[AmountReading | None]) -> AmountReading | None:
    """The amount when every copy of it printed agrees, else None: two different figures are never guessed between."""
    distinct = {r.value for r in readings if r is not None}
    if len(distinct) != 1 or any(r is None for r in readings):
        return None
    return next(r for r in readings if r is not None)


class SanitasRecognizer(LayoutRecognizer):
    """Sanitas's payment notice: a letter, then two copies of one receipt (the customer's and the collaborating
    bank's) each with a row `HASTA EL: <ddmmyy> <issuer> <reference> <ddmmyy> EUR <amount>`. The amount is held once;
    the only full date is the pay-by date, which is suggested, not found, because it is not an issue date."""

    id = "sanitas"
    # The CIF is public and printed on the notice, but is given as fixed knowledge (suggested) so that a contacto
    # named like the provider is still matched by name, as for the other notices.
    constants = {
        "provider_name": "Sanitas S.A. de Seguros",
        "provider_country": "ES",
        "provider_tax_id": "A28037042",
    }
    fingerprint = re.compile(r"Sanitas[ \t]+S\.[ \t]?A\.?[ \t]+de[ \t]+Seguros", re.I)

    _ROW = re.compile(
        rf"^HASTA EL:[ \t]*(?P<due>\d{{6}})\b[^\n]*?\bEUR[ \t]+(?P<n>{AMOUNT})[ \t]*$", re.M
    )

    def read(self, text: str, context: RecognizerContext) -> ParsedDocument:
        rows = list(self._ROW.finditer(text))
        total = _the_one([amount_of(m.group("n")) for m in rows]) if rows else None
        dues = {m.group("due") for m in rows}
        issued = _compact_date(next(iter(dues))) if len(dues) == 1 else None
        return _notice(
            self.id,
            self.constants,
            issued=issued,
            issued_state=DraftFieldState.SUGGESTED,
            currency="EUR" if total else None,
            total=total,
            # Health insurance is an IVA-exempt service (owner's judgement).
            operation=OperationType.EXEMPT,
        )


def _compact_date(digits: str) -> date | None:
    """`311226` (ddmmyy, as the notice prints its pay-by date) or None."""
    try:
        return date(2000 + int(digits[4:6]), int(digits[2:4]), int(digits[0:2]))
    except ValueError:
        return None


class TgssRecognizer(LayoutRecognizer):
    """A bank's advice of a direct debit of the Seguridad Social cuota, claimed by the debit concept `TGSS.
    COTIZACION`. Two layouts: Santander labels the figures (`Fecha:`, `Moneda:`, `Importe de operación:`), CaixaBank
    prints a row `<date> ... TGSS. COTIZACION ...` and the amount alone on a line (twice: the row's and the total).
    No currency is printed by CaixaBank; the cuota is always paid in euros, so EUR is the layout's own knowledge."""

    id = "tgss"
    constants = {"provider_name": "Tesorería General de la Seguridad Social", "provider_country": "ES"}
    fingerprint = re.compile(r"\bTGSS\.?[ \t]+COTIZACI[OÓ]N", re.I)

    _S_DATE = re.compile(r"^Fecha:[ \t]*(?P<v>\d{1,2}[./-]\d{1,2}[./-]\d{2,4})[ \t]*$", re.M)
    _S_TOTAL = re.compile(rf"^Importe de operaci[oó]n:[ \t]*(?P<n>{AMOUNT})[ \t]*$", re.M | re.I)
    _S_CURRENCY = re.compile(r"^Moneda:[ \t]*(?P<v>[A-Z]{3})\b", re.M)
    _C_DATE = re.compile(r"^(?P<v>\d{1,2}[./-]\d{1,2}[./-]\d{2,4})[ \t]+[^\n]*?\bTGSS\b", re.M)
    _C_ROW_AMOUNT = re.compile(rf"\b\d{{4,5}}-\d{{2}}[ \t]+(?P<n>{AMOUNT})[ \t]*$", re.M)
    _C_ALONE = re.compile(r"^[ \t]*(?P<n>\d{1,3}(?:\.\d{3})*,\d{2})[ \t]*$", re.M)

    def read(self, text: str, context: RecognizerContext) -> ParsedDocument:
        santander = self._S_TOTAL.search(text)
        if santander is not None:
            total = amount_of(santander.group("n"))
            issued = date_of(_group(self._S_DATE, text))
            currency = _group(self._S_CURRENCY, text) or "EUR"
        else:
            readings = [amount_of(m.group("n")) for m in (*self._C_ROW_AMOUNT.finditer(text), *self._C_ALONE.finditer(text))]
            total = _the_one(readings) if readings else None
            issued = date_of(_group(self._C_DATE, text))
            currency = "EUR"
        return _notice(
            self.id,
            self.constants,
            issued=issued,
            issued_state=DraftFieldState.FOUND,
            currency=currency if total else None,
            total=total,
            # A Seguridad Social cuota is not subject to IVA (owner's judgement).
            operation=OperationType.NON_SUBJECT,
        )


def _group(pattern: re.Pattern[str], text: str) -> str | None:
    match = pattern.search(text)
    return None if match is None else match.group("v")
