"""Provider recognizers: one layout each, claimed by the provider's own legal name at the start of a line.

A fingerprint is never a bare brand word: a customer's address can say `Apple` or `Anthropic`, but a line that begins
with the provider's full legal name is the provider's header. The name as printed is a `found` value (the fixed name
stays in the constants, which is how a contacto is matched); the country is fixed knowledge and reaches the draft as
`suggested`; everything else is read from the text with labels that tolerate
the jumbling of `pypdf`'s default mode (an amount before its label, a label row followed by its value rows)."""

import re

from app.core.money import money
from app.services.expense_pdf.common import (
    AMOUNT,
    CURRENCY_SYMBOL,
    LayoutRecognizer,
    amount_of,
    currency_code,
    date_of,
    group,
    invoice_document,
    rate_of,
    reverse_charge_printed,
)
from app.services.expense_pdf.model import ParsedDocument, RecognizerContext
from app.services.expense_pdf.parsing import AmountReading, normalise_tax_id

_RATE = r"\d{1,2}(?:[.,]\d{1,2})?"


def _card_amount_line(label: str) -> str:
    """`Total $20.00 USD`: a label, an optional symbol, the amount and an optional currency code."""
    return rf"^{label}[ \t]+(?:(?P<cur>{CURRENCY_SYMBOL})[ \t]*)?(?P<n>{AMOUNT})(?:[ \t]+(?P<code>[A-Z]{{3}}))?[ \t]*$"


class _CardInvoice(LayoutRecognizer):
    """The layout Anthropic and OpenAI share (a card-billing invoice): labelled number and date, a `Bill to` block, a
    line item `qty unit-price tax% amount`, `Subtotal`, `Total` and `Amount due $x USD`, tax stated as a footnote."""

    _NUMBER = re.compile(r"^Invoice number[ \t]+(?P<v>\S+)[ \t]*$", re.M)
    _ISSUED = re.compile(r"^Date of issue[ \t]+(?P<v>[^\n]+)$", re.M)
    # No two adjacent optional runs of blanks: a hostile line of spaces must not make a match quadratic.
    _SUBTOTAL = re.compile(_card_amount_line("Subtotal"), re.M)
    _TOTAL = re.compile(_card_amount_line("Total"), re.M)
    _DUE = re.compile(_card_amount_line("Amount due"), re.M)
    _LINE = re.compile(
        rf"^\d+[ \t]+(?:{CURRENCY_SYMBOL}[ \t]*)?{AMOUNT}[ \t]+(?P<rate>{_RATE})[ \t]*%[ \t]+(?:{CURRENCY_SYMBOL}[ \t]*)?{AMOUNT}[ \t]*$",
        re.M,
    )
    # `IE VAT IE...`, `EU OSS VAT EU...`: the provider's number sits above `Bill to`, the customer's below it.
    _VAT = re.compile(r"^[A-Z]{2}(?:[ \t]+OSS)?[ \t]+VAT[ \t]+(?P<v>\S+)[ \t]*$", re.M)

    def read(self, text: str, context: RecognizerContext) -> ParsedDocument:
        subtotal = self._SUBTOTAL.search(text)
        total = self._TOTAL.search(text)
        due = self._DUE.search(text)
        currency = None
        for match in (due, total, subtotal):
            if match is not None:
                currency = currency_code(match.group("code") or match.group("cur"))
                if currency:
                    break
        rates = {rate_of(m.group("rate")) for m in self._LINE.finditer(text)}
        header = text.split("Bill to", 1)[0]
        base = amount_of(subtotal.group("n")) if subtotal else None
        iva_rate = next(iter(rates)) if len(rates) == 1 else None
        total_reading = amount_of(total.group("n")) if total else None
        iva_amount = None
        if base is not None and total_reading is not None and iva_rate:
            # The tax is only a footnote: the cuota the printed rate gives on the printed subtotal stands for the
            # missing line, so the base is kept and only a real gap against the total warns.
            iva_amount = AmountReading(money(base.value * iva_rate / 100))
        return invoice_document(
            self.id,
            self.constants,
            context,
            number=group(self._NUMBER, text, "v"),
            issued=date_of(group(self._ISSUED, text, "v")),
            currency=currency,
            base=base,
            iva_rate=iva_rate,
            iva_amount=iva_amount,
            total=total_reading,
            tax_id=next(
                (m.group("v") for m in self._VAT.finditer(header) if not _is_entity_vat(m.group("v"), context)), None
            ),
            reverse_charge=reverse_charge_printed(text),
        )


def _is_entity_vat(value: str, context: RecognizerContext) -> bool:
    return normalise_tax_id(value) == context.entity_tax_id


class AnthropicRecognizer(_CardInvoice):
    id = "anthropic"
    constants = {"provider_name": "Anthropic Ireland, Limited", "provider_country": "IE"}
    fingerprint = re.compile(r"^[ \t]*Anthropic[ \t]+Ireland,?[ \t]+Limited[ \t]*$", re.M | re.I)
    name_pattern = fingerprint


class OpenAIRecognizer(_CardInvoice):
    id = "openai"
    constants = {"provider_name": "OpenAI OpCo, LLC", "provider_country": "US"}
    fingerprint = re.compile(r"^[ \t]*OpenAI[ \t]+OpCo,?[ \t]+LLC[ \t]*$", re.M | re.I)
    name_pattern = fingerprint


class AppleRecognizer(LayoutRecognizer):
    """Apple's Spanish-language store invoice: labelled number and dates, `CIF:` under the provider's address, then a
    `Base imponible / IVA / Tasa de IVA` table whose values follow the label row, and `Precio total (incl. IVA)`."""

    id = "apple"
    # The invoice charges Spanish IVA under a Spanish tax number (ES prefix) although the address is in Ireland, so
    # the country is Spain: an `IE` country would make the save refuse the `ES` tax id.
    constants = {"provider_name": "Apple Distribution International Ltd.", "provider_country": "ES"}
    fingerprint = re.compile(r"^[ \t]*Apple[ \t]+Distribution[ \t]+International\b", re.M | re.I)
    name_pattern = re.compile(r"Apple[ \t]+Distribution[ \t]+International(?:[ \t]+Ltd\.?)?", re.I)

    _NUMBER = re.compile(r"^N[úu]mero de factura:[ \t]*(?P<v>\S+)[ \t]*$", re.M | re.I)
    _DATE = re.compile(r"^Fecha de factura:[ \t]*(?P<v>[^\n]+)$", re.M | re.I)
    _TAX_ID = re.compile(r"^CIF:[ \t]*(?P<v>[A-Z0-9\-]{8,14})[ \t]*$", re.M)
    _TABLE = re.compile(
        rf"^Base imponible[^\n]*\n[ \t]*(?P<base>{AMOUNT})[ \t]+(?P<iva>{AMOUNT})[ \t]+(?P<rate>{_RATE})[ \t]*%", re.M | re.I
    )
    _TOTAL = re.compile(rf"^Precio total \(incl\. IVA\)[ \t]+(?P<code>[A-Z]{{3}})[ \t]+(?P<n>{AMOUNT})[ \t]*$", re.M | re.I)

    def read(self, text: str, context: RecognizerContext) -> ParsedDocument:
        table = self._TABLE.search(text)
        total = self._TOTAL.search(text)
        return invoice_document(
            self.id,
            self.constants,
            context,
            number=group(self._NUMBER, text, "v"),
            issued=date_of(group(self._DATE, text, "v")),
            currency=currency_code(total.group("code")) if total else None,
            base=amount_of(table.group("base")) if table else None,
            iva_rate=rate_of(table.group("rate")) if table else None,
            iva_amount=amount_of(table.group("iva")) if table else None,
            total=amount_of(total.group("n")) if total else None,
            tax_id=group(self._TAX_ID, text, "v"),
        )


def _amount_around(label: str, text: str) -> re.Match[str] | None:
    """An amount printed before its label (`16,00 €TOTAL FACTURA`, how Digi comes out) or after it."""
    # No two adjacent optional runs of blanks: the blanks and the optional `€` are one sequence.
    before = re.search(rf"^[ \t]*(?P<n>{AMOUNT})[ \t]*(?:€[ \t]*)?{label}", text, re.M)
    if before is not None:
        return before
    return re.search(rf"{label}[ \t:]*(?:€[ \t]*)?(?P<n>{AMOUNT})[ \t]*(?:€[ \t]*)?$", text, re.M)


class DigiRecognizer(LayoutRecognizer):
    """Digi's two-page invoice: `FACTURA Número:`, `Fecha de emisión`, and the totals block where each amount comes
    BEFORE its label (`16,00 €TOTAL FACTURA`, `13,23 €IMPORTE (base imponible)`, `2,77 €IMPUESTOS (21.00% IVA)`)."""

    id = "digi"
    constants = {"provider_name": "DIGI Spain Telecom, S.A.U.", "provider_country": "ES"}
    fingerprint = re.compile(r"^[ \t]*DIGI[ \t]+Spain[ \t]+Telecom,?[ \t]+S\.A\.U\.", re.M | re.I)
    name_pattern = fingerprint

    _NUMBER = re.compile(r"^FACTURA[ \t]+N[úu]mero:[ \t]*(?P<v>[A-Za-z0-9\-]+)", re.M)
    _DATE = re.compile(r"^Fecha de emisi[óo]n[ \t]+(?P<v>[^\n]+)$", re.M)
    # Provider's `NIF A-12345678.` in the footer; the customer's is `NIF/NIE`, a different label.
    _TAX_ID = re.compile(r"(?<![/\w])NIF[ \t]+(?P<v>[A-Z][A-Z0-9\-]{7,11})\b", re.M)
    _RATE = re.compile(rf"IMPUESTOS[ \t]*\((?P<rate>{_RATE})[ \t]*%")

    def read(self, text: str, context: RecognizerContext) -> ParsedDocument:
        total = _amount_around(r"TOTAL FACTURA(?:[ \t]*\([^)\n]{0,60}\))?", text)
        base = _amount_around(r"IMPORTE \(base imponible\)", text)
        iva = _amount_around(r"IMPUESTOS \(", text)
        rate = self._RATE.search(text)
        tax_ids = [m.group("v") for m in self._TAX_ID.finditer(text)]
        return invoice_document(
            self.id,
            self.constants,
            context,
            number=group(self._NUMBER, text, "v"),
            issued=date_of(group(self._DATE, text, "v")),
            currency="EUR" if (total or base or iva) else None,
            base=amount_of(base.group("n")) if base else None,
            iva_rate=rate_of(rate.group("rate")) if rate else None,
            iva_amount=amount_of(iva.group("n")) if iva else None,
            total=amount_of(total.group("n")) if total else None,
            tax_id=next((t for t in tax_ids if not _is_entity_vat(t, context)), None),
        )


class ExpresHubRecognizer(LayoutRecognizer):
    """The coworking invoice: the provider's name and tax id on two lines, then an unlabelled number (`INV-n`) and
    date line, and `Subtotal:`, `IVA (21.00%):` and `Total:` each followed by `EUR amount`."""

    id = "expreshub"
    constants = {"provider_name": "ExpresHub Arte SL", "provider_country": "ES"}
    fingerprint = re.compile(r"^[ \t]*ExpresHub[ \t]+Arte[ \t]+SL[ \t]*$", re.M | re.I)
    name_pattern = fingerprint

    _TAX_ID = re.compile(r"^[ \t]*ExpresHub[ \t]+Arte[ \t]+SL[ \t]*\n[ \t]*(?P<v>[A-Z]\d{7}[A-Z0-9])[ \t]*$", re.M | re.I)
    _NUMBER_DATE = re.compile(r"^(?P<n>INV-[A-Za-z0-9\-]+)[ \t]*\n[ \t]*(?P<date>[^\n]+)$", re.M)
    _SUBTOTAL = re.compile(rf"^Subtotal:[ \t]*(?P<code>[A-Z]{{3}})[ \t]+(?P<n>{AMOUNT})[ \t]*$", re.M)
    _IVA = re.compile(rf"^IVA[ \t]*\((?P<rate>{_RATE})[ \t]*%\):[ \t]*(?P<code>[A-Z]{{3}})[ \t]+(?P<n>{AMOUNT})[ \t]*$", re.M)
    _TOTAL = re.compile(rf"^Total:[ \t]*(?P<code>[A-Z]{{3}})[ \t]+(?P<n>{AMOUNT})[ \t]*$", re.M)

    def read(self, text: str, context: RecognizerContext) -> ParsedDocument:
        head = self._NUMBER_DATE.search(text)
        subtotal, iva, total = self._SUBTOTAL.search(text), self._IVA.search(text), self._TOTAL.search(text)
        codes = {m.group("code") for m in (subtotal, iva, total) if m is not None}
        return invoice_document(
            self.id,
            self.constants,
            context,
            number=head.group("n") if head else None,
            issued=date_of(head.group("date")) if head else None,
            currency=currency_code(codes.pop()) if len(codes) == 1 else None,
            base=amount_of(subtotal.group("n")) if subtotal else None,
            iva_rate=rate_of(iva.group("rate")) if iva else None,
            iva_amount=amount_of(iva.group("n")) if iva else None,
            total=amount_of(total.group("n")) if total else None,
            tax_id=group(self._TAX_ID, text, "v"),
        )


class UcbiRecognizer(LayoutRecognizer):
    """UCBI's invoice: `Fecha Número ...` as a label row with the date and number on the next line, and a label row
    `Tipo IVA Base Cuota Total de factura` whose values (`21% base`, then `cuota total`) are on the following lines."""

    id = "ucbi"
    constants = {"provider_name": "Ukrainian Consulting & Business Integration, S.L.", "provider_country": "ES"}
    fingerprint = re.compile(r"^[ \t]*UKRAINIAN[ \t]+CONSULTING[ \t]*&[ \t]*BUSINESS\b", re.M | re.I)
    # The name wraps after `BUSINESS` in the sample; the rest is read only when it follows.
    name_pattern = re.compile(
        r"UKRAINIAN[ \t]+CONSULTING[ \t]*&[ \t]*BUSINESS(?:\s{1,3}INTEGRATION,?[ \t]*S\.?L\.?)?", re.I
    )

    _HEAD = re.compile(
        r"^Fecha[ \t]+N[úu]mero[^\n]*\n[ \t]*(?P<date>\d{1,2}[./-]\d{1,2}[./-]\d{2,4})[ \t]+(?P<n>[A-Za-z0-9./\-]+)", re.M
    )
    _TABLE = re.compile(r"^Tipo IVA[ \t]+Base[ \t]+Cuota[ \t]+Total[^\n]*\n(?P<rest>(?:(?![ \t]*Observaciones)[^\n]*\n){1,5})", re.M)
    _RATE = re.compile(rf"(?P<rate>{_RATE})[ \t]*%")
    _AMOUNT = re.compile(rf"(?P<n>{AMOUNT})[ \t]*€")
    _CURRENCY = re.compile(r"^Moneda:[ \t]*(?P<v>[A-Z]{3})\b", re.M)
    _TAX_ID = re.compile(r"^NIF:[ \t]*(?P<v>[A-Z]\d{7}[A-Z0-9])\b", re.M)

    def read(self, text: str, context: RecognizerContext) -> ParsedDocument:
        head = self._HEAD.search(text)
        table = self._TABLE.search(text)
        rates: list[re.Match[str]] = []
        amounts: list[AmountReading | None] = []
        if table is not None:
            rest = table.group("rest")[:400]  # bounds the unanchored amount search on a hostile line
            rates = list(self._RATE.finditer(rest))
            # The rate token holds a `%`, so its digits are not read again as an amount (`21% 80,00 €`).
            amounts = [amount_of(m.group("n")) for m in self._AMOUNT.finditer(rest)]
        complete = len(rates) == 1 and len(amounts) == 3 and all(a is not None for a in amounts)
        base, iva, total = amounts if complete else (None, None, None)
        return invoice_document(
            self.id,
            self.constants,
            context,
            number=head.group("n") if head else None,
            issued=date_of(head.group("date")) if head else None,
            currency=group(self._CURRENCY, text, "v") or ("EUR" if complete else None),
            base=base,
            iva_rate=rate_of(rates[0].group("rate")) if complete else None,
            iva_amount=iva,
            total=total,
            tax_id=group(self._TAX_ID, text, "v"),
        )
