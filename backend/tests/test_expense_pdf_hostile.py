"""Hostile text: no 100,000-character document makes any recognizer slow, whatever the shape. The reader caps the text at
about 100,000 characters, which bounds the input but not the work of a super-linear pattern, so every registered
recognizer (and the generic reader) is fed each shape both raw (its own patterns must be linear) and through `recognize`
(which also caps runs of blanks), and the reading must also never raise on an absurd amount."""

import time
from decimal import Decimal

import pytest

from app.core.expense_pdf import MAX_TEXT_CHARS, DraftDocumentKind
from app.services.expense_pdf import registry
from app.services.expense_pdf.model import ParsedDocument, RecognizerContext
from app.services.expense_pdf.parsing import cap_runs, read_amount
from app.services.expense_pdf.reader import extract_text
from app.services.expense_pdf.registry import GENERIC, ordered_recognizers, recognize
from tests.expense_pdf_helpers import make_pdf
from tests.helpers import auth_headers, create_entity

CONTEXT = RecognizerContext(entity_tax_id="12345678Z")
LIMIT_SECONDS = 2.0
SIZE = MAX_TEXT_CHARS
LABELS = ["Total", "NIF", "Factura", "Invoice number", "Base", "IVA", "Fecha", "Tax", "VAT", "Subtotal", "Amount due"]


def _fill(unit: str, size: int = SIZE) -> str:
    return (unit * (size // len(unit) + 1))[:size]


def _shapes() -> dict[str, str]:
    shapes: dict[str, str] = {}
    for label in LABELS:
        shapes[f"{label}+spaces+!"] = label + " " * (SIZE - len(label) - 1) + "!"
        shapes[f"{label}+tabs+!"] = label + "\t" * (SIZE - len(label) - 1) + "!"
        shapes[f"{label}+spaces+1"] = label + " " * (SIZE - len(label) - 1) + "1"
        shapes[f"{label}+mixed blanks+x"] = label + _fill(" \t", SIZE - len(label) - 1) + "x"
        shapes[f"{label} repeated"] = _fill(label + " ")
        shapes[f"{label} lines repeated"] = _fill(label + "\n")
        shapes[f"{label}: lines of spaces"] = _fill(label + ":" + " " * 40 + "\n")
    shapes["Total 1 + 2000 spaces + x"] = "Total 1" + " " * 2000 + "x"
    shapes["Total 1 + 5000 spaces + x"] = "Total 1" + " " * 5000 + "x"
    shapes["NIF + 99000 spaces + !"] = "NIF" + " " * 99000 + "!"
    shapes["Factura + 99000 spaces + !"] = "Factura" + " " * 99000 + "!"
    shapes["Issuer repeated, no Client"] = _fill("Issuer\n") + "Invoice no. Date\n"
    shapes["Issuer repeated before layout"] = "Invoice no. Date\n" + _fill("Issuer\n")
    shapes["Issuer repeated on one line"] = _fill("Issuer ")
    shapes["Nombre del Cliente openers"] = _fill("NOMBRE EMPRESA ")
    shapes["Nombre del Cliente repeated"] = _fill("Nombre del Cliente ")
    shapes["NOMBRE EMPRESA then closers"] = "NOMBRE EMPRESA " + _fill("Nombre del Cliente ")
    shapes["CIF/NIE repeated"] = _fill("CIF/NIE ")
    shapes["CIF/NIE: repeated"] = _fill("CIF/NIE: VAT: ")
    shapes["CIF/NIE lines"] = _fill("CIF/NIE:\n")
    shapes["amount digits"] = "Total " + "1" * (SIZE - 6)
    shapes["amount digits+x"] = "Total " + "1" * (SIZE - 7) + "x"
    shapes["amount digit groups"] = "Total " + _fill("1 ", SIZE - 6) + "x"
    shapes["amount three-digit groups"] = "Total " + _fill("1 111 ", SIZE - 6) + "x"
    shapes["amount commas"] = "Total " + _fill("1,", SIZE - 6) + "x"
    shapes["amount dots and commas"] = "Total " + _fill("1.,", SIZE - 6) + "x"
    shapes["amount digits dots commas spaces"] = "Total " + _fill("12,3. 4", SIZE - 6) + "!"
    shapes["amount euro signs"] = "Total " + _fill("1 € ", SIZE - 6)
    shapes["Base imponible table"] = "Base imponible\n" + _fill("1 111 ") + "\n"
    shapes["Base imponible table lines"] = _fill("Base imponible\n1 111 1 111\n")
    shapes["Tipo IVA table"] = "Tipo IVA Base Cuota Total\n" + _fill("21% 1 ") + "\n"
    shapes["Tipo IVA table lines"] = _fill("Tipo IVA Base Cuota Total\n")
    shapes["TOTAL FACTURA ("] = _fill("TOTAL FACTURA (")
    shapes["IMPUESTOS ("] = _fill("IMPUESTOS (21")
    shapes["HASTA EL"] = "HASTA EL: 311226 " + _fill("EUR ")
    shapes["HASTA EL lines"] = _fill("HASTA EL: 311226 x EUR 1 x\n")
    shapes["TGSS date lines"] = _fill("01.01.26 TGSS\n")
    shapes["TGSS date no closer"] = "01.01.26 " + _fill("x ")
    shapes["tabs"] = _fill("\t")
    shapes["tabs and newlines"] = _fill("\t\n")
    shapes["spaces"] = " " * SIZE
    shapes["blank lines"] = "\n" * SIZE
    shapes["blank lines with spaces"] = _fill(" \n")
    shapes["single long line of letters"] = "a" * SIZE
    shapes["single long line of digits"] = "1" * SIZE
    shapes["single long line of words"] = _fill("word ")
    shapes["single long line of commas"] = "," * SIZE
    shapes["no-break spaces"] = "Total" + " " * (SIZE - 6) + "1"
    shapes["date words"] = "Fecha " + _fill("May ")
    shapes["date numbers"] = "Fecha " + _fill("1 ")
    shapes["date weekday"] = "Fecha " + _fill("Mon ")
    shapes["invoice number long"] = "Invoice number " + "A" * (SIZE - 16)
    shapes["Bill to repeated"] = _fill("Bill to\n")
    shapes["Company address details"] = _fill("Company  address  details: ES\n")
    shapes["order ids"] = _fill("403-0000001 -0000002 ")
    shapes["Invoice No lines"] = _fill("Invoice No 1 Invoice Date: 1\n")
    shapes["Seller VAT lines"] = _fill("Seller VAT No.: 1\n")
    shapes["comma country"] = _fill(", ")
    shapes["Subtotal then lines"] = "Subtotal " + _fill("$1 ") + "\n" + _fill("Total $1 USD\n")
    return shapes


# What each recognizer's fingerprint needs, so its `read` runs on the hostile body too.
HEADERS = {
    "issued_invoice_own_layout": "Invoice no. Date\nIssuer Acme\n",
    "issued_invoice_template": "NOMBRE EMPRESA Acme Nombre del Cliente Beta\nCIF/NIE: 1 VAT: 2\n",
    "anthropic": "Anthropic Ireland, Limited\nInvoice number AB12\nDate of issue May 1, 2026\n",
    "openai": "OpenAI OpCo, LLC\nInvoice number AB12\nDate of issue May 1, 2026\n",
    "apple": "Apple Distribution International Ltd.\nCIF: ESN0000001A\n",
    "digi": "DIGI Spain Telecom, S.A.U.\nFACTURA Número: DGFC1\n",
    "expreshub": "ExpresHub Arte SL\nB12345674\nINV-1\n",
    "ucbi": "UKRAINIAN CONSULTING & BUSINESS\nINTEGRATION, SL.\nFecha Número\n",
    "marketplace_seller": "Invoice No 2025 Invoice Date: 17.11.25\n403-0000001 -0000002\n",
    "sanitas": "Sanitas S.A. de Seguros\n",
    "tgss": "TGSS. COTIZACION\n",
    "generic": "",
}

SHAPES = _shapes()
RECOGNIZERS = [*ordered_recognizers(), GENERIC]


def _timed(call) -> float:
    started = time.perf_counter()
    call()
    return time.perf_counter() - started


@pytest.fixture(scope="module")
def slowest():
    record: list[tuple[float, str]] = []
    yield record
    if record:
        print(f"\nslowest hostile case: {max(record)[0]:.3f}s ({max(record)[1]})")


def test_every_shape_is_a_full_size_document():
    assert len(SHAPES) > 100
    assert all(0 < len(text) <= 2 * SIZE + 100 for text in SHAPES.values())
    assert sum(len(text) >= SIZE - 100 for text in SHAPES.values()) > 100


@pytest.mark.parametrize("shape", list(SHAPES))
def test_recognize_is_fast_and_never_raises_on_any_shape(shape, slowest):
    text = SHAPES[shape]
    elapsed = _timed(lambda: recognize(text, CONTEXT))
    slowest.append((elapsed, f"recognize/{shape}"))
    assert elapsed < LIMIT_SECONDS


@pytest.mark.parametrize("recognizer", RECOGNIZERS, ids=[r.id for r in RECOGNIZERS])
def test_each_recognizer_reads_every_shape_fast_raw_and_capped(recognizer, slowest):
    header = HEADERS[recognizer.id]
    for name, shape in SHAPES.items():
        for mode, body in (("raw", shape), ("capped", cap_runs(shape))):
            text = header + body

            def run(text=text):
                try:
                    if recognizer.matches(text, CONTEXT):
                        recognizer.parse(text, CONTEXT)
                    recognizer.parse(text, CONTEXT)
                except Exception:  # noqa: BLE001 - only the time matters here; `recognize` never lets one escape
                    pass

            elapsed = _timed(run)
            slowest.append((elapsed, f"{recognizer.id}/{mode}/{name}"))
            assert elapsed < LIMIT_SECONDS, f"{recognizer.id}/{mode}/{name}: {elapsed:.2f}s"


@pytest.mark.parametrize("recognizer", RECOGNIZERS, ids=[r.id for r in RECOGNIZERS])
def test_every_recognizer_fingerprint_repeated_without_its_closing_labels_is_fast(recognizer, slowest):
    header = HEADERS[recognizer.id]
    if not header:
        pytest.skip("the generic reader has no fingerprint")
    text = _fill(header)
    elapsed = _timed(lambda: recognize(text, CONTEXT))
    slowest.append((elapsed, f"fingerprint repeated/{recognizer.id}"))
    assert elapsed < LIMIT_SECONDS


def test_a_pdf_with_long_runs_of_blanks_is_extracted_and_read_fast(slowest):
    rows = ["Total" + " " * 3000 + "!", "NIF" + " " * 3000, "Factura" + " " * 3000 + "!", "Issuer", "Issuer", "x" * 2000]
    started = time.perf_counter()
    text = extract_text(make_pdf(rows))
    recognize(text, CONTEXT)
    elapsed = time.perf_counter() - started
    slowest.append((elapsed, "pdf"))
    assert elapsed < LIMIT_SECONDS


# --- the runs are capped ------------------------------------------------------------------------------------------------


def test_cap_runs_keeps_what_a_layout_needs_and_bounds_the_rest():
    assert cap_runs("Customer  name：  x   y") == "Customer  name：  x   y"
    assert cap_runs("a" + " " * 5000 + "b") == "a    b"
    assert cap_runs("a \t \t \t b") == "a    b"
    assert cap_runs("a\n\n\n\n\n\n\nb") == "a\n\n\nb"
    assert cap_runs("a\n \n \n \n \nb") == "a\n\n\nb"
    assert len(cap_runs(" " * SIZE)) == 4


def test_the_extracted_text_is_capped_too():
    text = extract_text(make_pdf(["Total" + " " * 2000 + "1", "", "", "", "", "", "end"]))
    assert " " * 5 not in text and "\n\n\n\n" not in text


# --- an absurd amount degrades instead of raising ------------------------------------------------------------------------


HUGE = "123456789012345678901234567890"


def test_an_amount_with_more_than_ten_integer_digits_is_refused_not_raised():
    for text in (HUGE, "12345678901", "12.345.678.901,00", "99999999999,99", "1" * 60, "1" * 500):
        assert read_amount(text) is None
    assert read_amount("9999999999,99").value == Decimal("9999999999.99")  # ten integer digits still fit
    assert read_amount("1 234,50").value == Decimal("1234.50")


def test_generic_reads_an_oversized_total_as_missing():
    document = recognize(f"Invoice number A1\nTotal {HUGE}\n", CONTEXT)

    assert document.recognizer == "generic"
    assert document.values["invoice_number"].value == "A1"
    assert "base_amount" not in document.values and "currency" not in document.values
    assert document.warnings == []


def test_a_provider_recognizer_degrades_on_an_oversized_amount():
    text = "ExpresHub Arte SL\nINV-1\n03 June 2026\n" f"Subtotal: EUR {HUGE}\nIVA (21.00%): EUR 1.00\nTotal: EUR {HUGE}\n"
    document = recognize(text, CONTEXT)

    assert document.recognizer == "expreshub"
    assert document.values["invoice_number"].value == "INV-1"
    assert "base_amount" not in document.values


def test_the_api_answers_200_for_an_oversized_total(client):
    headers = auth_headers(client)
    entity = create_entity(client, headers, nif="12345678Z")
    url = f"/api/v1/entities/{entity}/expenses/import-pdf"
    pdf = make_pdf(["Invoice number A1", f"Total {HUGE}"])
    response = client.post(url, files={"file": ("invoice.pdf", pdf, "application/pdf")}, headers=headers)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["values"]["invoice_number"] == "A1"
    assert body["values"]["base_amount"] is None and body["fields"]["base_amount"]["state"] == "missing"


# --- the registry never raises --------------------------------------------------------------------------------------------


def test_a_generic_reader_that_raises_gives_an_empty_unknown_document(monkeypatch, caplog):
    class Broken:
        id = "generic"

        def parse(self, text, context):
            raise RuntimeError("secret document text ZQX-7731")

    monkeypatch.setattr(registry, "GENERIC", Broken())
    with caplog.at_level("DEBUG"):
        document = recognize("nothing a layout claims", CONTEXT)

    assert isinstance(document, ParsedDocument)
    assert document.document_kind is DraftDocumentKind.UNKNOWN
    assert document.values == {} and document.warnings == [] and document.constants == {}
    assert "RuntimeError" in caplog.text and "ZQX-7731" not in caplog.text
