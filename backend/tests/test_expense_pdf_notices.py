"""The notice recognizers (an insurer's payment notice and the bank advices of a Seguridad Social direct debit), on
synthetic texts that copy the real layouts, and the contacto match by the fixed provider name."""

from datetime import date
from decimal import Decimal

import pytest

from app.core.currencies import Currency
from app.core.expense_pdf import DraftDocumentKind, DraftFieldState, DraftWarningCode
from app.core.operations import OperationType
from app.services.expense_pdf.model import ParsedDocument, RecognizerContext
from app.services.expense_pdf.registry import recognize
from tests.expense_pdf_helpers import make_pdf
from tests.helpers import auth_headers, create_entity

CONTEXT = RecognizerContext(entity_tax_id="12345678Z")

SANITAS = """Sanitas Seguros
Calle Falsa, 1
28000 Madrid
Madrid, Diciembre de 2026
Sanitas S.A de Seguros R.M. de Madrid H 1F 1T1L 1 S 3ª Inscr - 1ª CIF A00000000
Estimado cliente:
Nos ponemos en contacto con usted para comunicarle que ya puede abonar el recibo, correspondiente a su póliza 00000000/0.
d) A través de transferencia bancaria, indicando su número de tarjeta de Sanitas o número de póliza, a la cuenta de Sanitas S.A.
de Seguros en BBVA, ES00 0000 0000 0000 0000 0000.
PERIODO DE PAGO EMISORA Nº DE REFERENCIA IDENTIFICACIÓN IMPORTE
HASTA EL:  311226 28000000-531 11100000000 311226 EUR 184,04
CONCEPTO PERIODO TOTAL CONCEPTO PERIODO TOTAL
PRIMA 1226/1226 184,04
*9050728000000531001110000000031122600000184040*
N.I.F. 12345678Z
DOE ,JANE
EJEMPLAR PARA EL CLIENTE
PERIODO DE PAGO EMISORA Nº DE REFERENCIA IDENTIFICACIÓN IMPORTE
HASTA EL:  311226 28000000-531 11100000000 311226 EUR 184,04
CONCEPTO PERIODO TOTAL CONCEPTO PERIODO TOTAL
PRIMA 1226/1226 184,04
N.I.F. 12345678Z
EJEMPLAR PARA LA ENTIDAD COLABORADORA"""

SANTANDER = """Banco Santander, S.A. Domicilio social: Paseo Falso, 9-12, 39004
Santander – R.M. de Cantabria, Hoja 1, C.I.F. A-00000013 BIC: BSCHESMM
Oficina:
0000
Fecha: 29-05-2026
ADEUDO POR DOMICILIACIÓN
EMISOR IMPORTE TITULAR
TGSS. COTIZACION 005
R.E.AUTONOMOS >> 88,56 EUR >> JANE DOE
ID Emisor:
Referencia:
000000000000000000000000000000
Moneda: EUR
Importe de operación: 88,56
Comisiones ( sobre  ):
NIF:
IBAN: ES0000000000000000000000
CONCEPTO:
PERIODO LIQUIDACION: 05/2026-05/2026
Nº de Recibo: 0000 0000 000 AAAAAAA / Nº de Factura: """

CAIXABANK = """CaixaBank, S.A. C/ Falsa, 2-4, 46002 València, NIF A00000019 - Inscrita R.M. Valencia, tomo 1

Director Ejecutivo
de Medios
Identificador cuenta IBAN
Total
Referencia
Fecha Valor Entidad ordenante/Identificador(*)
Domiciliación de pagos
Cargo
Fecha
Importe
Código Cuenta Cliente (CCC)
Titular
L0000-000-000000
30.09.26 XXXX XXXX XX XXXXXX0000 ES00 XXXX XXXX XXXX XXXX 0000 000000000000000000000000
30.09.26 TGSS. COTIZACION 005 R.E.AUTONOMOS JANE DOEES00000A0000000APERIODO LIQUIDACION: 09/2026-09/2026
JANE DOE 00000-00 88,56
88,56
162730 00004 470518 0118 10470518 00470660 BIC-CAIXESBBXXX 0569 019 011 343417626307-12 U
Teléfono oficina: 961837630"""


def _parse(text: str) -> ParsedDocument:
    return recognize(text, CONTEXT)


def _assert_a_notice(document: ParsedDocument, recognizer: str, issued: date, state: DraftFieldState, total: str):
    assert document.recognizer == recognizer
    assert document.document_kind is DraftDocumentKind.NOTICE
    assert document.values["expense_date"].value == issued
    assert document.values["expense_date"].state is state
    assert document.values["currency"].value is Currency.EUR
    # Never a base from the total, and no invoice number or tax id.
    assert document.values["base_amount"].value is None
    assert document.values["base_amount"].code is DraftWarningCode.TOTAL_ONLY
    assert document.values["iva_rate"].value == Decimal("0.00")
    assert document.values["iva_rate"].state is DraftFieldState.SUGGESTED
    for name in ("invoice_number", "provider_tax_id", "original_amount", "operation_type"):
        assert name not in document.values
    assert [w.code for w in document.warnings] == [DraftWarningCode.NOT_AN_INVOICE, DraftWarningCode.TOTAL_ONLY]
    assert total in document.warnings[1].message
    # Both warnings about the total carry it, with its currency.
    for warning in document.warnings:
        assert (warning.total, warning.currency) == (Decimal(total), "EUR")


def test_sanitas_holds_the_amount_of_both_copies_once_and_dates_it_by_the_pay_by_row():
    document = _parse(SANITAS)

    _assert_a_notice(document, "sanitas", date(2026, 12, 31), DraftFieldState.SUGGESTED, "184.04")
    assert document.constants["provider_name"] == "Sanitas S.A. de Seguros"
    assert document.constants["provider_country"] == "ES"
    assert document.constants["operation_type"] is OperationType.EXEMPT


def test_sanitas_with_two_different_amounts_on_its_copies_picks_none():
    head, sep, tail = SANITAS.rpartition("311226 EUR 184,04")  # the bank's copy
    assert sep
    document = _parse(f"{head}311226 EUR 99,99{tail}")

    assert document.recognizer == "sanitas"
    assert "currency" not in document.values
    assert [w.code for w in document.warnings] == [DraftWarningCode.NOT_AN_INVOICE]


def test_the_santander_advice_is_a_tgss_notice_dated_and_valued_by_its_labels():
    document = _parse(SANTANDER)

    _assert_a_notice(document, "tgss", date(2026, 5, 29), DraftFieldState.FOUND, "88.56")
    assert document.constants == {
        "provider_name": "Tesorería General de la Seguridad Social",
        "provider_country": "ES",
        "operation_type": OperationType.NON_SUBJECT,
    }


def test_the_caixabank_advice_is_a_tgss_notice_read_from_its_jumbled_rows():
    document = _parse(CAIXABANK)

    _assert_a_notice(document, "tgss", date(2026, 9, 30), DraftFieldState.FOUND, "88.56")


@pytest.mark.parametrize("text", [SANTANDER, CAIXABANK])
def test_a_banks_name_and_tax_id_are_never_the_provider(text):
    document = _parse(text)

    assert "provider_tax_id" not in document.values and "provider_name" not in document.values
    assert "tax_id" not in " ".join(document.constants)
    assert "Santander" not in document.constants["provider_name"] and "Caixa" not in document.constants["provider_name"]


def test_a_caixabank_advice_with_two_different_amounts_picks_none():
    document = _parse(CAIXABANK.replace("\n88,56\n162730", "\n77,00\n162730"))

    assert document.recognizer == "tgss"
    assert "currency" not in document.values
    assert [w.code for w in document.warnings] == [DraftWarningCode.NOT_AN_INVOICE]
    assert (document.warnings[0].total, document.warnings[0].currency) == (None, None)


def test_a_tgss_advice_whose_labels_are_gone_is_a_notice_with_nothing_filled():
    document = _parse("Banco X\nTGSS. COTIZACION 005\nnothing else\n")

    assert document.recognizer == "tgss"
    assert set(document.values) == {"iva_rate"}
    assert [w.code for w in document.warnings] == [DraftWarningCode.NOT_AN_INVOICE]


@pytest.mark.parametrize(
    "text",
    [
        "Invoice number: A-1\nBill to Jane Doe, Calle Sanitas 4\nTotal 10,00 €\n",
        "Invoice number: A-1\nNote: TGSS paid separately\nTotal 10,00 €\n",
        "Domiciliación de pagos\nENDESA ENERGIA\nImporte 50,00\n30.09.26 ENDESA ENERGIA\n",
    ],
)
def test_other_documents_that_mention_the_same_words_are_not_notices(text):
    assert _parse(text).document_kind is not DraftDocumentKind.NOTICE


# --- over HTTP: the contacto named like the provider is matched and its category suggested ------------------------


def _upload(client, headers, entity, lines):
    return client.post(
        f"/api/v1/entities/{entity}/expenses/import-pdf",
        files={"file": ("advice.pdf", make_pdf(lines), "application/pdf")},
        headers=headers,
    )


@pytest.mark.parametrize(
    ("lines", "name", "operation"),
    [
        (SANTANDER.split("\n"), "Tesorería General de la Seguridad Social", "non_subject"),
        (SANITAS.split("\n"), "Sanitas S.A. de Seguros", "exempt"),
    ],
)
def test_a_contacto_named_like_the_provider_is_matched_and_suggests_its_category(client, lines, name, operation):
    headers = auth_headers(client)
    entity = create_entity(client, headers, nif="12345678Z")
    contact = client.post(
        f"/api/v1/entities/{entity}/contacts",
        json={"name": name.upper(), "default_category": "642", "default_deductible_percentage": "100"},
        headers=headers,
    ).json()

    response = _upload(client, headers, entity, lines)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["document_kind"] == "notice"
    assert body["values"]["contact_id"] == contact["id"]
    assert (body["values"]["category"], body["fields"]["category"]["state"]) == ("642", "suggested")
    assert body["values"]["provider_name"] == name and body["fields"]["provider_name"]["state"] == "suggested"
    assert body["values"]["iva_rate"] == "0.00" and body["fields"]["iva_rate"]["state"] == "suggested"
    assert body["values"]["base_amount"] is None and body["fields"]["base_amount"]["state"] == "missing"
    assert [w["code"] for w in body["warnings"]] == ["not_an_invoice", "total_only"]
    assert all(w["total"] in ("88.56", "184.04") and w["currency"] == "EUR" for w in body["warnings"])
    # Suggested by the recognizer (the contacto has no default operation type); never found.
    assert (body["values"]["operation_type"], body["fields"]["operation_type"]["state"]) == (operation, "suggested")


def test_a_contactos_default_operation_type_wins_over_the_notices(client):
    headers = auth_headers(client)
    entity = create_entity(client, headers, nif="12345678Z")
    client.post(
        f"/api/v1/entities/{entity}/contacts",
        json={"name": "SANITAS S.A. DE SEGUROS", "default_operation_type": "taxable"},
        headers=headers,
    )

    body = _upload(client, headers, entity, SANITAS.split("\n")).json()

    assert (body["values"]["operation_type"], body["fields"]["operation_type"]["state"]) == ("taxable", "suggested")


def test_without_a_contacto_the_notice_still_names_the_provider_as_suggested(client):
    headers = auth_headers(client)
    entity = create_entity(client, headers, nif="12345678Z")

    body = _upload(client, headers, entity, SANTANDER.split("\n")).json()

    assert body["values"]["contact_id"] is None
    assert body["values"]["category"] is None and body["fields"]["category"]["state"] == "missing"
    assert body["values"]["provider_name"] == "Tesorería General de la Seguridad Social"
    assert body["values"]["expense_date"] == "2026-05-29" and body["fields"]["expense_date"]["state"] == "found"
