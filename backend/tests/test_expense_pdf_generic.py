"""The registry and the generic fallback, on short synthetic texts (no PDF involved)."""

from datetime import date
from decimal import Decimal

import pytest

from app.core.currencies import Currency
from app.core.expense_pdf import DraftDocumentKind, DraftFieldState, DraftWarningCode
from app.services.expense_pdf import registry
from app.services.expense_pdf.generic import GENERIC_ID
from app.services.expense_pdf.model import FieldValue, ParsedDocument, RecognizerContext
from app.services.expense_pdf.registry import recognize

ENTITY = "12345678Z"
CONTEXT = RecognizerContext(entity_tax_id=ENTITY)

SELLER_FIRST = """Acme Widgets Ltd
NIF: B12345674
Invoice number: INV-2026-0042
Invoice date: 22/10/2026
Customer
Jane Doe
NIF: 12345678Z
Base imponible 100,00 €
IVA 21% 21,00 €
Total 121,00 €
"""

SELLER_LAST = """Customer
Jane Doe
NIF: ES12345678Z
Acme Widgets Ltd
CIF: B12345674
"""


def _parse(text: str, context: RecognizerContext = CONTEXT) -> ParsedDocument:
    return recognize(text, context)


def _value(document: ParsedDocument, name: str):
    entry = document.values.get(name)
    return None if entry is None else entry.value


def test_an_unknown_text_ends_in_generic_and_fills_only_labelled_fields():
    document = _parse(SELLER_FIRST)
    assert document.recognizer == GENERIC_ID
    assert document.document_kind is DraftDocumentKind.INVOICE
    assert _value(document, "invoice_number") == "INV-2026-0042"
    assert _value(document, "expense_date") == date(2026, 10, 22)
    assert _value(document, "provider_tax_id") == "B12345674"
    assert _value(document, "currency") is Currency.EUR
    assert _value(document, "base_amount") == Decimal("100.00")
    assert _value(document, "iva_rate") == Decimal("21.00")
    assert document.warnings == []
    assert {n for n, v in document.values.items() if v.value is not None and v.state is DraftFieldState.FOUND} == {
        "invoice_number", "expense_date", "provider_tax_id", "currency", "base_amount", "iva_rate",
    }
    assert document.values["invoice_type"].state is DraftFieldState.SUGGESTED


def test_the_generic_fallback_never_reads_a_provider_name():
    document = _parse(SELLER_FIRST)
    assert "provider_name" not in document.values
    assert document.constants == {}
    assert all(
        "Acme" not in str(entry.value) and "Jane" not in str(entry.value) for entry in document.values.values()
    )


def test_text_without_labels_yields_nothing_and_no_exception():
    document = _parse("Hello there\nThis is a letter about 123 things.\nBest regards")
    assert document.recognizer == GENERIC_ID
    assert document.document_kind is DraftDocumentKind.UNKNOWN
    assert document.values == {}
    assert document.warnings == []


@pytest.mark.parametrize("text", [SELLER_FIRST, SELLER_LAST, SELLER_LAST.replace("ES12345678Z", "12345678Z")])
def test_the_entitys_own_tax_id_is_never_the_provider(text):
    entry = _parse(text).values.get("provider_tax_id")
    assert entry is None or normalise(entry.value) != ENTITY


def normalise(value: str) -> str:
    return value.removeprefix("ES")


def test_customer_block_first_and_last_both_choose_the_seller():
    first = _parse("Customer\nNIF: ES12345678Z\nSeller\nNIF: B12345674\n")
    last = _parse("Seller\nCIF: B12345674\nCustomer\nNIF: ES 12345678-Z\n")
    assert _value(first, "provider_tax_id") == "B12345674"
    assert _value(last, "provider_tax_id") == "B12345674"


def test_with_only_the_entitys_id_the_provider_tax_id_is_missing():
    document = _parse("Customer\nNIF: 12345678Z\nTotal 10,00 €\n")
    assert "provider_tax_id" not in document.values


def test_two_different_other_tax_ids_are_ambiguous():
    document = _parse("NIF: B12345674\nNIF: A58818501\n")
    assert "provider_tax_id" not in document.values


def test_two_different_invoice_numbers_or_dates_are_ambiguous():
    document = _parse("Invoice number: A-1\nFactura: 77\nFecha: 01/02/2026\nInvoice date: 03/02/2026\n")
    assert "invoice_number" not in document.values
    assert "expense_date" not in document.values


def test_the_same_label_printed_twice_with_one_value_counts_once():
    document = _parse("Invoice number: A-1\nFactura A-1\nFecha: 01/02/2026\nFecha 01/02/2026\n")
    assert _value(document, "invoice_number") == "A-1"
    assert _value(document, "expense_date") == date(2026, 2, 1)


@pytest.mark.parametrize(
    "line",
    ["Invoice number: INV-1", "Factura INV-1", "N.º de factura: INV-1", "Nº factura INV-1", "Número de factura: INV-1", "Invoice #INV-1"],
)
def test_invoice_number_labels(line):
    assert _value(_parse(line), "invoice_number") == "INV-1"


def test_a_title_is_not_an_invoice_number():
    document = _parse("FACTURA\nSIMPLIFICADA\nFactura simplificada\n")
    assert "invoice_number" not in document.values


@pytest.mark.parametrize(
    "line", ["Fecha: 22/10/2026", "Fecha de emisión: 22.10.2026", "Date of issue: October 22, 2026", "Invoice Date 22 Oct 2026"]
)
def test_date_labels(line):
    assert _value(_parse(line), "expense_date") == date(2026, 10, 22)


def test_a_due_date_is_not_the_invoice_date():
    assert "expense_date" not in _parse("Fecha de vencimiento: 22/10/2026\nDue date: 22/10/2026").values


def test_a_month_and_year_only_date_is_missing():
    assert "expense_date" not in _parse("Fecha: octubre 2026").values


def test_a_lone_total_gives_the_currency_and_total_only_with_no_base():
    document = _parse("Total 119,35 €\n")
    assert _value(document, "currency") is Currency.EUR
    assert document.values["base_amount"] == FieldValue(None, DraftFieldState.MISSING, DraftWarningCode.TOTAL_ONLY)
    [warning] = document.warnings
    assert warning.code is DraftWarningCode.TOTAL_ONLY
    assert "119.35" in warning.message
    assert warning.fields == ("base_amount",)


def test_two_different_totals_are_not_read():
    document = _parse("Total 119,35 €\nTotal 200,00 €\n")
    assert document.values.get("currency") is None
    assert document.warnings == []


def test_a_usd_invoice_returns_the_original_amount_and_no_euro_field():
    document = _parse("Invoice number: US-77\nSubtotal $20.00\nTax 0% $0.00\nTotal $20.00\n")
    assert _value(document, "currency") is Currency.USD
    assert _value(document, "original_amount") == Decimal("20.00")
    assert "base_amount" not in document.values
    assert _value(document, "iva_rate") == Decimal("0.00")
    assert not [n for n in document.values if n.startswith("exchange_rate")]


def test_an_unsupported_currency_is_missing_with_a_warning_and_no_amount():
    document = _parse("Subtotal 100.00 GBP\nVAT 20% 20.00 GBP\nTotal 120.00 GBP\n")
    assert document.values["currency"] == FieldValue(None, DraftFieldState.MISSING, DraftWarningCode.UNSUPPORTED_CURRENCY)
    assert "base_amount" not in document.values and "original_amount" not in document.values
    [warning] = document.warnings
    assert warning.code is DraftWarningCode.UNSUPPORTED_CURRENCY


def test_a_currency_named_only_in_the_text_is_unsupported_without_a_marker_in_the_message():
    document = _parse("Prices are in CHF\nTotal 120,00\n")

    [warning] = document.warnings
    assert warning.code is DraftWarningCode.UNSUPPORTED_CURRENCY
    assert "OTHER" not in warning.message and "not supported" in warning.message


def test_one_cent_rounding_passes_without_a_warning():
    document = _parse("Base imponible 13,23\nIVA 21% 2,77\nTOTAL FACTURA 16,00 €\n")
    assert _value(document, "base_amount") == Decimal("13.23")
    assert document.warnings == []
    assert document.values["base_amount"].state is DraftFieldState.FOUND


def test_amounts_that_do_not_add_up_are_kept_as_printed_and_flagged():
    document = _parse("Base imponible 100,00\nIVA 21% 21,00\nTotal 130,00 €\n")
    assert _value(document, "base_amount") == Decimal("100.00")
    assert _value(document, "iva_rate") == Decimal("21.00")
    for name in ("base_amount", "iva_rate"):
        assert document.values[name].state is DraftFieldState.WARNING
        assert document.values[name].code is DraftWarningCode.AMOUNTS_DO_NOT_ADD_UP
    [warning] = document.warnings
    assert warning.code is DraftWarningCode.AMOUNTS_DO_NOT_ADD_UP
    assert warning.fields == ("base_amount", "iva_rate")
    assert "130.00" in warning.message
    assert (warning.total, warning.currency) == (Decimal("130.00"), "EUR")


def test_a_thousands_looking_amount_is_flagged_ambiguous():
    document = _parse("Base imponible 1,000\nIVA 21% 210,00\nTotal 1.210,00 €\n")
    assert _value(document, "base_amount") == Decimal("1000.00")
    assert document.values["base_amount"].code is DraftWarningCode.AMBIGUOUS_AMOUNT
    assert [w.code for w in document.warnings] == [DraftWarningCode.AMBIGUOUS_AMOUNT]


def test_the_currency_symbol_elsewhere_in_the_text_is_used_only_when_unique():
    assert _value(_parse("Pay by card in €\nTotal 10,00\n"), "currency") is Currency.EUR
    assert "currency" not in _parse("EUR and USD accepted\nTotal 10,00\n").values


def test_a_total_next_to_iva_label_is_not_a_total():
    document = _parse("Total IVA 21,00 €\nTotal base 100,00 €\n")
    assert document.values == {}


# --- registry ------------------------------------------------------------------------------------------------------


class _Fake:
    def __init__(self, id, claims=True, boom=False):
        self.id, self.claims, self.boom = id, claims, boom

    def matches(self, text, context):
        return self.claims

    def parse(self, text, context):
        if self.boom:
            raise RuntimeError("secret document text must not be logged")
        return ParsedDocument(self.id, DraftDocumentKind.NOTICE, {}, [], {"provider_name": "Fake Provider"})


def test_groups_are_tried_in_the_fixed_order(monkeypatch):
    monkeypatch.setattr(registry, "ISSUED_INVOICE_DETECTORS", [_Fake("issued", claims=False)])
    monkeypatch.setattr(registry, "PROVIDER_RECOGNIZERS", [_Fake("provider-a"), _Fake("provider-b")])
    monkeypatch.setattr(registry, "NOTICE_RECOGNIZERS", [_Fake("notice")])
    assert _parse("anything").recognizer == "provider-a"
    monkeypatch.setattr(registry, "ISSUED_INVOICE_DETECTORS", [_Fake("issued")])
    assert _parse("anything").recognizer == "issued"
    monkeypatch.setattr(registry, "ISSUED_INVOICE_DETECTORS", [])
    monkeypatch.setattr(registry, "PROVIDER_RECOGNIZERS", [_Fake("provider-a", claims=False)])
    assert _parse("anything").recognizer == "notice"
    monkeypatch.setattr(registry, "NOTICE_RECOGNIZERS", [])
    assert _parse("anything").recognizer == GENERIC_ID


def test_a_recognizer_that_raises_falls_back_without_logging_the_document(monkeypatch, caplog):
    monkeypatch.setattr(registry, "PROVIDER_RECOGNIZERS", [_Fake("broken", boom=True)])
    with caplog.at_level("DEBUG"):
        document = _parse("Invoice number: A-9")
    assert document.recognizer == GENERIC_ID
    assert _value(document, "invoice_number") == "A-9"
    assert "secret" not in caplog.text and "A-9" not in caplog.text
    assert "broken" in caplog.text
