"""The issued-invoice detectors: the app's own invoice PDF and the standard template, on synthetic data."""

from datetime import date
from decimal import Decimal

import pytest

from app.core.expense_pdf import DraftDocumentKind, DraftWarningCode
from app.core.operations import OperationType
from app.models.entity import LegalEntity
from app.models.income import Income
from app.services.expense_pdf.model import RecognizerContext
from app.services.expense_pdf.parsing import normalise_tax_id
from app.services.expense_pdf.reader import extract_text
from app.services.expense_pdf.registry import recognize
from app.services.invoice_pdf import render_invoice

ENTITY_NIF = "X0000000T"
CONTEXT = RecognizerContext(entity_tax_id=normalise_tax_id(ENTITY_NIF))

TEMPLATE = """NOMBRE EMPRESA Acme Studio Nombre del Cliente Beta Ltd
C.P.: 46000 Ciudad: VALENCIA C.P.: 00000 Ciudad: Tallin
CIF/NIE: {issuer_cif} VAT: {issuer_vat} CIF/NIE: {client_cif} VAT: {client_vat}
Teléfono: +34600000000 Teléfono:
N FACTURA FECHA FACTURA
260009 17.09.2026
FORMA DE PAGO
Transferencia bancaria
Cantidad Descripcion Precio, Euro Total, Euro
1 Prestación de servicios conforme al contrato / Provision of services under contract 1 000,00 1 000,00
Total bruto 1 000,00
IVA, 0% 0,00
TOTAL FACTURA 1 000,00
Operación intracomunitaria exenta de IVA según artículo 21 Ley 37/1992 del IVA y
Reglamento UE 282/2011 – inversión del sujeto pasivo (reverse charge)
 FACTURA
Dirección:  Calle Falsa 1, Valencia Dirección: Example 5, Tallinn, Estonia
e-mail: a@example.com e-mail: """


def _template(issuer: str = ENTITY_NIF, client: str = "EE000000000", issuer_vat: str | None = None) -> str:
    return TEMPLATE.format(
        issuer_cif=issuer,
        issuer_vat=f"ES{issuer}" if issuer_vat is None else issuer_vat,
        client_cif="",
        client_vat=client,
    )


def _own_layout_pdf(entity_nif: str = ENTITY_NIF, client_tax_id: str = "SC000000") -> str:
    entity = LegalEntity(name="Acme Studio", nif=entity_nif, address="Calle Falsa 1\n46000 Valencia", email="a@example.com")
    income = Income(
        invoice_number="260001",
        issue_date=date(2026, 7, 31),
        client_name="Beta Ltd",
        client_tax_id=client_tax_id,
        client_country="GB",
        client_address="1 Road\nEdinburgh",
        description="Services",
        base_amount=Decimal("855.00"),
        iva_rate=Decimal("21.00"),
        irpf_withholding_rate=Decimal("0.00"),
        operation_type=OperationType.TAXABLE,
        payment_iban="ES9121000418450200051332",
    )
    return extract_text(render_invoice(income, entity))


def _assert_issued(text: str, recognizer: str, context: RecognizerContext = CONTEXT) -> None:
    document = recognize(text, context)

    assert document.recognizer == recognizer
    assert document.document_kind is DraftDocumentKind.ISSUED_INVOICE
    assert document.values == {}
    assert [w.code for w in document.warnings] == [DraftWarningCode.ISSUED_INVOICE]


# --- the app's own invoice PDF ---------------------------------------------------------------------------------------


def test_the_apps_own_invoice_is_detected_for_the_issuing_entity():
    _assert_issued(_own_layout_pdf(), "issued_invoice_own_layout")


@pytest.mark.parametrize("printed", ["ES X0000000T", "es-x0000000t", "X-0000000-T", "X0000000T"])
def test_the_own_layout_is_detected_whatever_the_tax_id_is_written_like(printed):
    context = RecognizerContext(entity_tax_id=normalise_tax_id(printed))

    _assert_issued(_own_layout_pdf(entity_nif="X0000000T"), "issued_invoice_own_layout", context)


def test_the_own_layout_issued_by_someone_else_is_not_detected():
    other = RecognizerContext(entity_tax_id=normalise_tax_id("Y1111111H"))

    document = recognize(_own_layout_pdf(), other)

    assert document.document_kind is not DraftDocumentKind.ISSUED_INVOICE


def test_an_own_layout_invoice_that_names_the_entity_as_client_is_not_an_issued_invoice():
    text = _own_layout_pdf(entity_nif="Y1111111H", client_tax_id=ENTITY_NIF)

    document = recognize(text, CONTEXT)

    assert document.document_kind is not DraftDocumentKind.ISSUED_INVOICE


# --- the standard template -------------------------------------------------------------------------------------------


def test_the_standard_template_is_detected_for_the_issuing_entity():
    _assert_issued(_template(), "issued_invoice_template")


def test_the_template_is_detected_with_only_the_vat_pair_or_a_spaced_id():
    _assert_issued(_template(issuer="", issuer_vat="ES X0000000-T"), "issued_invoice_template")
    _assert_issued(_template(issuer="X 0000000 T", issuer_vat=""), "issued_invoice_template")


def test_the_template_issued_by_someone_else_is_not_detected():
    document = recognize(_template(issuer="Y1111111H"), CONTEXT)

    assert document.document_kind is not DraftDocumentKind.ISSUED_INVOICE


def test_a_template_invoice_that_names_the_entity_as_client_is_not_detected():
    text = TEMPLATE.format(issuer_cif="Y1111111H", issuer_vat="ESY1111111H", client_cif=ENTITY_NIF, client_vat=f"ES{ENTITY_NIF}")

    assert recognize(text, CONTEXT).document_kind is not DraftDocumentKind.ISSUED_INVOICE


def test_a_received_invoice_naming_the_entity_as_customer_is_not_an_issued_invoice():
    text = "Invoice\nSupplier Ltd\nNIF: B12345674\nCustomer\nAcme Studio\nCIF: X0000000T\nTotal 10,00 €\n"

    assert recognize(text, CONTEXT).document_kind is not DraftDocumentKind.ISSUED_INVOICE
