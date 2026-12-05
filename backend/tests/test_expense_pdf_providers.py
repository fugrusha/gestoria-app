"""The provider recognizers, on synthetic texts that copy each real layout (label order, separators, line breaks and
the jumbling of `pypdf`'s default mode) with invented names, tax ids, addresses and amounts."""

from datetime import date
from decimal import Decimal

import pytest

from app.core.currencies import Currency
from app.core.expense_pdf import DraftDocumentKind, DraftFieldState, DraftWarningCode
from app.core.invoice_types import InvoiceType
from app.core.operations import OperationType
from app.services.expense_pdf.model import ParsedDocument, RecognizerContext
from app.services.expense_pdf.registry import recognize

CONTEXT = RecognizerContext(entity_tax_id="12345678Z")

FOUND, SUGGESTED = DraftFieldState.FOUND, DraftFieldState.SUGGESTED

ANTHROPIC = """
ABCD1234EF567890 · $20.00 USD due November 4, 2026 Page 1 of 1
Invoice
Invoice number ABCD1234EF567890
Date of issue November 4, 2026
Date due November 4, 2026
Anthropic Ireland, Limited
1 Example Street
Dublin 4
Ireland
billing@example.com
IE VAT IE0000000XX
Bill to
Jane Doe
1 Calle Falsa
46000 Valencia
Spain
jane@example.com
ES VAT ES12345678Z
$20.00 USD due November 4, 2026
Pay online
Reverse charge applies - Customer to account for tax under Article 196 of Directive 2006/112/EC.
Description Qty Unit price Tax Amount
Claude Pro
Nov 4Dec 4, 2026
1 $20.00 0% $20.00

Subtotal $20.00
Total $20.00
Amount due $20.00 USD
1 Tax to be paid on reverse charge basis

1"""

OPENAI = """
0123456789AB · $20.00 USD due October 18, 2026 Page 1 of 1
Invoice
Invoice number 0123456789AB
Date of issue October 18, 2026
Date due October 18, 2026
OpenAI OpCo, LLC
1 Example Avenue
Springfield, California 90000
United States
ar@example.com
EU OSS VAT EU000000000
Bill to
Jane Doe
1 Calle Falsa
12345678Z
46000 Valencia Valencia
Spain
34 600 00 00 00
jane@example.com
ES VAT ES12345678Z
$20.00 USD due October 18, 2026
Pay online
Description Qty Unit price Tax Amount
ChatGPT Plus Subscription (per seat)
Oct 18Nov 18, 2026
1 $20.00 0% $20.00

Subtotal $20.00
Total $20.00
Amount due $20.00 USD
1 Tax to be paid on reverse charge basis

1"""

APPLE = """Factura
Apple Distribution International Ltd.
1 Example Estate
Example, Cork
Ireland
CIF: ESN0000001A

Número de factura:   UA00000001
Número de pedido Apple:  AEV0000001
Fecha de factura:  07.04.2026
Fecha de emisión:   07.04.2026
Nº de cliente: 200000
Número de IVA del cliente: ES12345678Z
Dirección de facturación
Jane Doe
Calle Falsa 1
46000 VALENCIA
SPAIN
Artículo Número del material Descripción del Producto Cantidad Enviada Precio Unitario excl. IVA Valor Extendido excl. IVA Impuestos %
000010 MXK00Z/A MAGIC TRACKPAD WH-INT
País de OrigenCN
1 100,00 100,00 21,00

Base imponible IVA Tasa de IVA
100,00 21,00 21,00 %
Precio total (incl. IVA)    EUR  121,00
Página 1 de 1"""

DIGI = """Puedes pagar online en
https://www.digimobil.es/pagos
DIGI Spain Telecom, S.A.U. Domicilio Social en Calle Falsa, 11, 28000 Alcobendas (Madrid).
NIF A-00000000. Registro Mercantil de Madrid al Tº. 1, Fº. 2, Sección 8, Hª. M-1. V1.0.
Pág. 1
FACTURA Número: DGFC0000000001
Periodo de consumo 15/09/2026 - 14/10/2026
Fecha de emisión 22/10/2026
Fecha de vencimiento 29/10/2026
DATOS DE CLIENTE
Código de cliente 12345678
Nombre y Apellidos Jane Doe
NIF/NIE 12345678Z
PRODUCTO O SERVICIO IMPORTE (Imp. incl.)
__________________________________________________________________________________________________________
EN CASA 16,00 €Fibra SMART 750Mb
__________________________________________________________________________________________________________
16,00 €TOTAL FACTURA (imp. incl.)
13,23 €IMPORTE (base imponible)
2,77 €IMPUESTOS (21.00% IVA) __________________________________________________________________________________________________________
Hola, esta es tu factura de octubre
Total a pagar (Impuestos incluidos): 16, 00€ Precio final
DIGI Spain Telecom, S.A.U. Domicilio Social en Calle Falsa, 11, 28000 Alcobendas (Madrid).
NIF A-00000000. Registro Mercantil de Madrid al Tº. 1, Fº. 2, Sección 8, Hª. M-1. V1.0.
FACTURA Número: DGFC0000000001
Pág. 2
Total sin impuestos 13,23 €___________________________________________________________________
Total 16,00 €
TOTAL SERVICIOS 16,00 €"""

EXPRESHUB = """To:
Jane Doe
12345678Z; ES12345678Z
Calle Falsa 1
València
Spain
46000
ExpresHub Arte SL
B12345674
C/ Falsa, 4
Valencia
46022
INV-0001
03 June 2026
Invoice Period:
3 June - 2 July
Invoice Paid:
03 June 2026
Description Quantity Unit Price SubTotal Tax
Hot Desk 1 140.50 140.50 21.00%
Subtotal: EUR 140.50
IVA (21.00%): EUR 29.50
Total: EUR 170.00
Paid On 03 June 2026 (CreditCard) EUR 170.00
Total Due: EUR 0.00
Payment Details
Purchase Reference: INV-0001"""

UCBI = """ www.ucbi.es

UKRAINIAN CONSULTING & BUSINESS
INTEGRATION, SL., B00000000
Dirección: Carrer Falsa, 9, 46000, Valencia, España
NIF: B00000000 / VAT : ESB00000000
E-Mail: info@example.com

Cliente
Jane Doe
NIE: 12345678Z

FACTURA
Fecha Número Número de orden Id. externa de orden Contrato
01.09.2026 2026.0001

Forma de pago Transferencia
bancaria
Moneda: EUR
№ Concepto Cantidad Precio Importe
1 Cuota mensual por contabilidad Keys, 1 80,00 € 80,00 €

Tipo IVA Base Cuota Total de factura
21% 80,00 €

16,80 € 96,80 €

Observaciones Firma y sello
UKRAINIAN CONSULTING & BUSINESS INTEGRATION, S.L. es el responsable del tratamiento de los datos personales"""

MARKET_A = """ Invoice
Example Seller Furniture Co., Ltd.
Invoice No 20250000001 Invoice Date: 17.11.25
Customer: Company:
Customer  name： Jane company  name：Example Seller  Furniture Co., Ltd.
Customer  address  details:Jane Doe Calle Falsa 1, Company  address  details：Block A, Example Park
Customer  address  details：España Company  address  details：Foshan, Guangdong,  528203
CIF: ES12345678Z Company  address  details：CN
CIF：N0000001A
Date Order I.D. Description Qty VAT % Price EUR VAT TOTAL
12.11.25 403-0000001 -0000002  Silla de Oficina 1 21.00% €264.45 €55.54 €319.99
Total Exc. VAT   €  264.45
VAT Amount    €    55.54
Shipping  Fee   €          -
Balance  Due   €  319.99
VAT Analysis:
VAT % VAT AMOUNT PRICE INC. VAT
21.0 €55.54 €319.99 """

MARKET_B = """INVOICE
Company name: Example Seller Technology Co., Ltd.
Seller VAT No.: N0000002B
Address:Room 402-2, Example Building, Example Community,
Example Street, Example District, Shenzhen, Guangdong, 518000, China
Order ID 403-0000003-0000004
Sold to
Jane Doe
Calle Falsa 1
Valencia
46000
Spain
VAT Number：
ES12345678Z
Purchase date Sun, 9 Nov 2025, 15:48 MET
Buyer account Jane
Product Details Quantity Unit price Discount Postage
Example Desk Lamp 1 €20.56 €3.99 €3.99
Subtotal: €16.99
VAT(21%) €3.57
Total €20.56"""


def _parse(text: str, context: RecognizerContext = CONTEXT) -> ParsedDocument:
    return recognize(text, context)


def _values(document: ParsedDocument) -> dict:
    return {name: (entry.value, entry.state) for name, entry in document.values.items()}


def test_anthropic_reads_a_usd_reverse_charge_invoice():
    document = _parse(ANTHROPIC)

    assert document.recognizer == "anthropic"
    assert document.document_kind is DraftDocumentKind.INVOICE
    assert _values(document) == {
        "invoice_number": ("ABCD1234EF567890", FOUND),
        "expense_date": (date(2026, 11, 4), FOUND),
        "provider_tax_id": ("IE0000000XX", FOUND),
        "operation_type": (OperationType.REVERSE_CHARGE, FOUND),
        "iva_rate": (Decimal("0.00"), FOUND),
        "currency": (Currency.USD, FOUND),
        "original_amount": (Decimal("20.00"), FOUND),
        "invoice_type": (InvoiceType.F1, SUGGESTED),
        "provider_name": ("Anthropic Ireland, Limited", FOUND),
    }
    # The name is printed (found); the fixed name and the country stay constants (the country is only suggested).
    assert document.constants == {"provider_name": "Anthropic Ireland, Limited", "provider_country": "IE"}
    assert "provider_country" not in document.values
    assert document.warnings == []
    # A USD invoice carries no euro figure.
    assert "base_amount" not in document.values


def test_openai_reads_the_footnote_reverse_charge_and_the_oss_number():
    document = _parse(OPENAI)

    assert document.recognizer == "openai"
    assert _values(document) == {
        "invoice_number": ("0123456789AB", FOUND),
        "expense_date": (date(2026, 10, 18), FOUND),
        "provider_tax_id": ("EU000000000", FOUND),
        "operation_type": (OperationType.REVERSE_CHARGE, FOUND),
        "iva_rate": (Decimal("0.00"), FOUND),
        "currency": (Currency.USD, FOUND),
        "original_amount": (Decimal("20.00"), FOUND),
        "invoice_type": (InvoiceType.F1, SUGGESTED),
        "provider_name": ("OpenAI OpCo, LLC", FOUND),
    }
    assert document.constants == {"provider_name": "OpenAI OpCo, LLC", "provider_country": "US"}
    assert document.warnings == []


def test_a_card_invoice_without_the_reverse_charge_wording_leaves_the_operation_type_alone():
    document = _parse(OPENAI.replace("1 Tax to be paid on reverse charge basis\n", ""))

    assert document.recognizer == "openai"
    assert "operation_type" not in document.values


def _taxed_card_invoice(total: str) -> str:
    text = OPENAI.replace("1 Tax to be paid on reverse charge basis\n", "")
    text = text.replace("1 $20.00 0% $20.00", "1 $20.00 21% $20.00")
    return text.replace("Total $20.00", f"Total {total}").replace("Amount due $20.00 USD", f"Amount due {total} USD")


def test_a_taxed_card_invoice_keeps_the_printed_subtotal_and_does_not_warn():
    document = _parse(_taxed_card_invoice("$24.20"))

    assert document.recognizer == "openai"
    assert document.values["iva_rate"].value == Decimal("21.00")
    assert document.values["original_amount"].value == Decimal("20.00")
    assert document.values["original_amount"].state is FOUND
    assert document.warnings == []


def test_a_taxed_card_invoice_whose_total_disagrees_with_the_rate_warns_and_keeps_the_printed_base():
    document = _parse(_taxed_card_invoice("$30.00"))

    assert document.values["original_amount"].value == Decimal("20.00")
    assert [w.code for w in document.warnings] == [DraftWarningCode.AMOUNTS_DO_NOT_ADD_UP]


def test_the_entity_is_never_the_provider_of_a_card_invoice():
    document = _parse(ANTHROPIC.replace("IE VAT IE0000000XX", "IE VAT ES12345678Z"))

    assert document.recognizer == "anthropic"
    assert "provider_tax_id" not in document.values


def test_apple_reads_its_table_and_the_spanish_tax_number():
    document = _parse(APPLE)

    assert document.recognizer == "apple"
    assert _values(document) == {
        "invoice_number": ("UA00000001", FOUND),
        "expense_date": (date(2026, 4, 7), FOUND),
        "provider_tax_id": ("ESN0000001A", FOUND),
        "iva_rate": (Decimal("21.00"), FOUND),
        "currency": (Currency.EUR, FOUND),
        "base_amount": (Decimal("100.00"), FOUND),
        "invoice_type": (InvoiceType.F1, SUGGESTED),
        "provider_name": ("Apple Distribution International Ltd.", FOUND),
    }
    # Spanish IVA under a Spanish tax number: a country other than ES would make the save refuse the ES prefix.
    assert document.constants == {"provider_name": "Apple Distribution International Ltd.", "provider_country": "ES"}
    assert document.warnings == []


def test_digi_reads_amounts_printed_before_their_labels_and_accepts_one_cent():
    document = _parse(DIGI)

    assert document.recognizer == "digi"
    assert _values(document) == {
        "invoice_number": ("DGFC0000000001", FOUND),
        "expense_date": (date(2026, 10, 22), FOUND),
        "provider_tax_id": ("A00000000", FOUND),
        "iva_rate": (Decimal("21.00"), FOUND),
        "currency": (Currency.EUR, FOUND),
        "base_amount": (Decimal("13.23"), FOUND),
        "invoice_type": (InvoiceType.F1, SUGGESTED),
        "provider_name": ("DIGI Spain Telecom, S.A.U.", FOUND),
    }
    # 13.23 + 2.77 = 16.00 although 21 % of 13.23 is 2.78: the check accepts a cent.
    assert document.warnings == []
    assert document.constants == {"provider_name": "DIGI Spain Telecom, S.A.U.", "provider_country": "ES"}


def test_digi_also_reads_a_label_followed_by_its_amount():
    text = DIGI.replace("16,00 €TOTAL FACTURA (imp. incl.)", "TOTAL FACTURA (imp. incl.) 16,00 €")
    text = text.replace("13,23 €IMPORTE (base imponible)", "IMPORTE (base imponible) 13,23 €")

    document = _parse(text)

    assert document.values["base_amount"].value == Decimal("13.23")
    assert document.warnings == []


def test_expreshub_reads_the_unlabelled_number_and_date_and_the_eur_lines():
    document = _parse(EXPRESHUB)

    assert document.recognizer == "expreshub"
    assert _values(document) == {
        "invoice_number": ("INV-0001", FOUND),
        "expense_date": (date(2026, 6, 3), FOUND),
        "provider_tax_id": ("B12345674", FOUND),
        "iva_rate": (Decimal("21.00"), FOUND),
        "currency": (Currency.EUR, FOUND),
        "base_amount": (Decimal("140.50"), FOUND),
        "invoice_type": (InvoiceType.F1, SUGGESTED),
        "provider_name": ("ExpresHub Arte SL", FOUND),
    }
    assert document.warnings == []
    assert document.constants == {"provider_name": "ExpresHub Arte SL", "provider_country": "ES"}


def test_ucbi_reads_the_label_row_then_the_value_rows():
    document = _parse(UCBI)

    assert document.recognizer == "ucbi"
    assert _values(document) == {
        "invoice_number": ("2026.0001", FOUND),
        "expense_date": (date(2026, 9, 1), FOUND),
        "provider_tax_id": ("B00000000", FOUND),
        "iva_rate": (Decimal("21.00"), FOUND),
        "currency": (Currency.EUR, FOUND),
        "base_amount": (Decimal("80.00"), FOUND),
        "invoice_type": (InvoiceType.F1, SUGGESTED),
        "provider_name": ("UKRAINIAN CONSULTING & BUSINESS INTEGRATION, SL.", FOUND),
    }
    assert document.warnings == []
    assert document.constants["provider_country"] == "ES"


def test_ucbi_with_two_tax_rates_reads_no_amount_instead_of_guessing():
    text = UCBI.replace("21% 80,00 €", "21% 80,00 €\n10% 10,00 €")
    assert text != UCBI

    document = _parse(text)

    assert document.recognizer == "ucbi"
    assert "base_amount" not in document.values and "iva_rate" not in document.values


def test_marketplace_layout_a_reads_two_digit_year_dates_and_the_sellers_own_tax_id():
    document = _parse(MARKET_A)

    assert document.recognizer == "marketplace_seller"
    assert _values(document) == {
        "provider_name": ("Example Seller Furniture Co., Ltd.", FOUND),
        "provider_country": ("CN", SUGGESTED),
        "invoice_number": ("20250000001", FOUND),
        "expense_date": (date(2025, 11, 17), FOUND),
        "provider_tax_id": ("N0000001A", FOUND),
        "iva_rate": (Decimal("21.00"), FOUND),
        "currency": (Currency.EUR, FOUND),
        "base_amount": (Decimal("264.45"), FOUND),
        "invoice_type": (InvoiceType.F1, SUGGESTED),
    }
    # 264.45 + 55.54 = 319.99 although 21 % of 264.45 is 55.53.
    assert document.warnings == []
    assert document.constants == {}


def test_marketplace_layout_b_has_no_invoice_number_and_reads_the_purchase_date():
    document = _parse(MARKET_B)

    assert document.recognizer == "marketplace_seller"
    assert _values(document) == {
        "provider_name": ("Example Seller Technology Co., Ltd.", FOUND),
        "provider_country": ("CN", SUGGESTED),
        "expense_date": (date(2025, 11, 9), FOUND),
        "provider_tax_id": ("N0000002B", FOUND),
        "iva_rate": (Decimal("21.00"), FOUND),
        "currency": (Currency.EUR, FOUND),
        "base_amount": (Decimal("16.99"), FOUND),
        "invoice_type": (InvoiceType.F1, SUGGESTED),
    }
    assert document.warnings == []


def test_the_marketplace_fingerprint_is_the_layout_not_a_seller():
    # A different seller name and tax id in the same layout is read the same way.
    document = _parse(MARKET_B.replace("Example Seller Technology Co., Ltd.", "Other Shop Ltd").replace("N0000002B", "N0000003C"))

    assert document.recognizer == "marketplace_seller"
    assert document.values["provider_name"].value == "Other Shop Ltd"
    assert document.values["provider_tax_id"].value == "N0000003C"


def test_a_printed_total_that_does_not_add_up_is_flagged_not_corrected():
    text = MARKET_A.replace("Balance  Due   €  319.99", "Balance  Due   €  330.00")
    assert text != MARKET_A

    document = _parse(text)

    assert document.values["base_amount"].value == Decimal("264.45")
    assert document.values["base_amount"].state is DraftFieldState.WARNING
    assert [w.code for w in document.warnings] == [DraftWarningCode.AMOUNTS_DO_NOT_ADD_UP]


# --- the entity's own tax id is never the provider's ---------------------------------------------------------------


def test_the_entity_is_not_the_provider_even_where_the_layout_prints_its_id_in_the_provider_slot():
    for text in (
        APPLE.replace("CIF: ESN0000001A", "CIF: ES12345678Z"),
        DIGI.replace("NIF A-00000000", "NIF 1234-5678-Z"),
        UCBI.replace("NIF: B00000000", "NIF: 12345678Z"),
        EXPRESHUB.replace("\nB12345674\n", "\nES 12345678 Z\n"),
        MARKET_B.replace("N0000002B", "ES12345678Z"),
    ):
        document = _parse(text)
        assert document.recognizer != "generic"
        assert "provider_tax_id" not in document.values


# --- a customer's data that mentions the provider's name does not claim the document ------------------------------


@pytest.mark.parametrize(
    ("brand_line", "claimed_by"),
    [
        ("Anthropic Street 5", "openai"),
        ("1 Road, c/o Anthropic Ireland, Limited", "openai"),
        ("OpenAI Road 1, OpenAI OpCo, LLC", "anthropic"),
        ("Street 3, Apple Distribution International", "digi"),
        ("Plaza 2, DIGI Spain Telecom, S.A.U.", "apple"),
        ("Calle 4, ExpresHub Arte SL", "digi"),
        ("Calle 5, Ukrainian Consulting & Business Integration", "expreshub"),
        ("Apple Orchard Road 3", "ucbi"),
    ],
)
def test_a_customer_address_that_mentions_another_provider_claims_nothing(brand_line, claimed_by):
    sources = {
        "anthropic": (ANTHROPIC, "1 Calle Falsa"),
        "openai": (OPENAI, "1 Calle Falsa"),
        "apple": (APPLE, "Calle Falsa 1"),
        "digi": (DIGI, "Nombre y Apellidos Jane Doe"),
        "expreshub": (EXPRESHUB, "Calle Falsa 1"),
        "ucbi": (UCBI, "Jane Doe"),
    }
    original, target = sources[claimed_by]
    text = original.replace(target, f"{target} {brand_line}" if claimed_by in ("digi", "ucbi") else brand_line)
    assert text != original

    assert _parse(text).recognizer == claimed_by


def test_a_text_with_only_a_brand_in_a_sentence_goes_to_generic():
    document = _parse("Thanks for shopping.\nI bought an Apple trackpad from Anthropic Ireland, Limited's office.\n")

    assert document.recognizer == "generic"


# --- a changed layout leaves the fields missing and raises nothing ---------------------------------------------------


@pytest.mark.parametrize(
    ("text", "recognizer"),
    [
        ("Anthropic Ireland, Limited\nsomething else\n", "anthropic"),
        ("OpenAI OpCo, LLC\nsomething else\n", "openai"),
        ("Factura\nApple Distribution International Ltd.\nsomething else\n", "apple"),
        ("DIGI Spain Telecom, S.A.U. Domicilio\nsomething else\n", "digi"),
        ("ExpresHub Arte SL\nsomething else\n", "expreshub"),
        ("UKRAINIAN CONSULTING & BUSINESS\nINTEGRATION, SL.\nsomething else\n", "ucbi"),
        ("Invoice\nSeller Ltd\nOrder ID 403-0000001-0000002\nSeller VAT No.: N0000001A\n", "marketplace_seller"),
    ],
)
def test_a_recognized_provider_whose_labels_are_gone_has_no_amounts_and_no_error(text, recognizer):
    document = _parse(text)

    assert document.recognizer == recognizer
    for name in ("invoice_number", "expense_date", "base_amount", "original_amount", "currency", "iva_rate"):
        assert name not in document.values
