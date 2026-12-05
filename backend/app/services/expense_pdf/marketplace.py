"""The marketplace-seller invoice layout: an invoice a third-party seller issues for an order on a large marketplace.

Sellers are individuals' companies and change, so the fingerprint is the LAYOUT, never a seller: an order id of the
marketplace's shape (`NNN-NNNNNNN-NNNNNNN`, which the PDF's jumbling can split with a space) together with one of the
two label sets seen. The seller's name, tax id and country are read from the document, never fixed:

- layout A: `Invoice` / seller name header, `Invoice No <n> Invoice Date: <dd.mm.yy>`, then `Total Exc. VAT`,
  `VAT Amount` and `Balance Due`, each with its currency symbol; the seller's `CIF:` follows the customer's.
- layout B: `INVOICE`, `Company name:`, `Seller VAT No.:`, `Purchase date <weekday, d Mon yyyy, time>` (no invoice
  number: the order id is not one), then `Subtotal:`, `VAT(21%)` and `Total`."""

import re

from app.core.expense_pdf import DraftFieldState
from app.services.expense_pdf.common import (
    AMOUNT,
    CURRENCY_SYMBOL,
    LayoutRecognizer,
    amount_of,
    compact,
    currency_code,
    date_of,
    invoice_document,
    rate_of,
)
from app.services.expense_pdf.model import FieldValue, ParsedDocument, RecognizerContext
from app.services.expense_pdf.parsing import normalise_tax_id

_RATE = r"\d{1,2}(?:[.,]\d{1,2})?"
_ORDER_ID = re.compile(r"\b\d{3}-\d{7}[ \t]?-\d{7}\b")
_COUNTRIES = {"china": "CN", "hong kong": "HK"}


def _amount_line(label: str) -> re.Pattern[str]:
    return re.compile(rf"^{label}[ \t:]*(?P<cur>{CURRENCY_SYMBOL})[ \t]*(?P<n>{AMOUNT})[ \t]*$", re.M)


class MarketplaceSellerRecognizer(LayoutRecognizer):
    id = "marketplace_seller"
    constants: dict[str, str] = {}

    _LAYOUT_A = re.compile(r"^Invoice No[ \t]+\S+[ \t]+Invoice Date:", re.M)
    _LAYOUT_B = re.compile(r"^Seller VAT No\.?:", re.M)

    _A_NAME = re.compile(r"\A\s*Invoice[ \t]*\n(?P<v>[^\n]+)")
    _A_HEAD = re.compile(r"^Invoice No[ \t]+(?P<n>\S+)[ \t]+Invoice Date:[ \t]*(?P<d>\S+)", re.M)
    _A_TAX_ID = re.compile(r"CIF:[ \t]*(?P<v>[A-Za-z0-9\-]+)")
    _A_COUNTRY = re.compile(r"Company[ \t]+address[ \t]+details:[ \t]*(?P<v>[A-Z]{2})[ \t]*$", re.M)
    _A_BASE = _amount_line(r"Total[ \t]+Exc\.[ \t]+VAT")
    _A_IVA = _amount_line(r"VAT[ \t]+Amount")
    _A_TOTAL = _amount_line(r"Balance[ \t]+Due")
    _A_RATE = re.compile(rf"(?P<rate>{_RATE})[ \t]*%[ \t]*{CURRENCY_SYMBOL}")

    _B_NAME = re.compile(r"^Company name:[ \t]*(?P<v>[^\n]+)$", re.M)
    _B_TAX_ID = re.compile(r"^Seller VAT No\.?:[ \t]*(?P<v>[A-Za-z0-9\-]+)", re.M)
    _B_COUNTRY = re.compile(r",[ \t]*(?P<v>China|Hong Kong)[ \t]*$", re.M | re.I)
    _B_DATE = re.compile(r"^Purchase date[ \t]+(?P<v>[^\n]+)$", re.M)
    _B_BASE = _amount_line("Subtotal")
    _B_IVA = re.compile(rf"^VAT[ \t]*\((?P<rate>{_RATE})[ \t]*%\)[ \t]*(?P<cur>{CURRENCY_SYMBOL})[ \t]*(?P<n>{AMOUNT})[ \t]*$", re.M)
    _B_TOTAL = re.compile(rf"^Total[ \t]+(?P<cur>{CURRENCY_SYMBOL})[ \t]*(?P<n>{AMOUNT})[ \t]*$", re.M)

    def matches(self, text: str, context: RecognizerContext) -> bool:
        text = text.replace("：", ":")
        has_layout = self._LAYOUT_A.search(text) or self._LAYOUT_B.search(text)
        return bool(has_layout) and _ORDER_ID.search(text) is not None

    def read(self, text: str, context: RecognizerContext) -> ParsedDocument:
        if self._LAYOUT_B.search(text) is not None:
            return self._read_b(text, context)
        return self._read_a(text, context)

    def _seller(self, name: str | None, country: str | None) -> dict[str, FieldValue]:
        extra: dict[str, FieldValue] = {}
        if name and compact(name):
            extra["provider_name"] = FieldValue(compact(name))
        if country:
            # An address, not a field of the document: suggested.
            extra["provider_country"] = FieldValue(country, DraftFieldState.SUGGESTED)
        return extra

    def _read_a(self, text: str, context: RecognizerContext) -> ParsedDocument:
        name = self._A_NAME.search(text)
        head = self._A_HEAD.search(text)
        base, iva, total = self._A_BASE.search(text), self._A_IVA.search(text), self._A_TOTAL.search(text)
        rate = self._A_RATE.search(text)
        country = self._A_COUNTRY.search(text)
        symbols = {m.group("cur") for m in (base, iva, total) if m is not None}
        tax_ids = [m.group("v") for m in self._A_TAX_ID.finditer(text)]
        return invoice_document(
            self.id,
            self.constants,
            context,
            number=head.group("n") if head else None,
            issued=date_of(head.group("d")) if head else None,
            currency=currency_code(symbols.pop()) if len(symbols) == 1 else None,
            base=amount_of(base.group("n")) if base else None,
            iva_rate=rate_of(rate.group("rate")) if rate else None,
            iva_amount=amount_of(iva.group("n")) if iva else None,
            total=amount_of(total.group("n")) if total else None,
            tax_id=next((t for t in tax_ids if normalise_tax_id(t) != context.entity_tax_id), None),
            extra=self._seller(name.group("v") if name else None, country.group("v") if country else None),
        )

    def _read_b(self, text: str, context: RecognizerContext) -> ParsedDocument:
        name = self._B_NAME.search(text)
        base, iva, total = self._B_BASE.search(text), self._B_IVA.search(text), self._B_TOTAL.search(text)
        country = self._B_COUNTRY.search(text)
        symbols = {m.group("cur") for m in (base, iva, total) if m is not None}
        tax_id = self._B_TAX_ID.search(text)
        purchase = self._B_DATE.search(text)
        return invoice_document(
            self.id,
            self.constants,
            context,
            issued=date_of(purchase.group("v")) if purchase else None,
            currency=currency_code(symbols.pop()) if len(symbols) == 1 else None,
            base=amount_of(base.group("n")) if base else None,
            iva_rate=rate_of(iva.group("rate")) if iva else None,
            iva_amount=amount_of(iva.group("n")) if iva else None,
            total=amount_of(total.group("n")) if total else None,
            tax_id=tax_id.group("v") if tax_id else None,
            extra=self._seller(
                name.group("v") if name else None, _COUNTRIES.get(country.group("v").lower()) if country else None
            ),
        )
