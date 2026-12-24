"""extract_text: limits, typed errors and sanitising, on PDFs built with fpdf2."""

import pytest

from app.core.expense_pdf import MAX_PAGES, MAX_TEXT_CHARS, ExpensePdfErrorCode
from app.services.expense_pdf import reader
from app.services.expense_pdf.reader import (
    ExpensePdfError,
    NotAPdf,
    NoText,
    TooManyPages,
    Unreadable,
    extract_text,
    sanitise,
)
from tests.expense_pdf_helpers import encrypted_pdf, image_only_pdf, make_pdf


def test_a_text_pdf_round_trips():
    text = extract_text(make_pdf(["Invoice number: INV-0001", "Total 20,00 €"]))
    assert "Invoice number: INV-0001" in text
    assert "Total 20,00 €" in text


def test_pages_up_to_the_limit_are_read():
    text = extract_text(make_pdf(["Hello"], pages=MAX_PAGES))
    assert text.count("Hello") == MAX_PAGES


@pytest.mark.parametrize(
    ("content", "error", "code"),
    [
        (make_pdf(["Hello"], pages=MAX_PAGES + 1), TooManyPages, ExpensePdfErrorCode.TOO_MANY_PAGES),
        (image_only_pdf(), NoText, ExpensePdfErrorCode.NO_TEXT),
        (b"just a text file renamed .pdf\n", NotAPdf, ExpensePdfErrorCode.NOT_A_PDF),
        (b"", NotAPdf, ExpensePdfErrorCode.NOT_A_PDF),
        (encrypted_pdf(make_pdf(["Hello"])), Unreadable, ExpensePdfErrorCode.UNREADABLE),
        (make_pdf(["Hello"])[:-400], Unreadable, ExpensePdfErrorCode.UNREADABLE),
        (b"%PDF-1.7\nnot really a pdf", Unreadable, ExpensePdfErrorCode.UNREADABLE),
    ],
    ids=["eleven-pages", "image-only", "text-file", "empty", "encrypted", "truncated", "garbage-after-header"],
)
def test_each_failure_raises_its_typed_error(content, error, code):
    with pytest.raises(error) as raised:
        extract_text(content)
    assert isinstance(raised.value, ExpensePdfError)
    assert raised.value.code == code
    assert raised.value.message


def test_sanitise_removes_nul_and_control_characters_but_keeps_whitespace():
    dirty = "A\x00B\x01C\x7fD\x1b[0m\ud800 E\tF\r\nG\rH\x0cI"
    assert sanitise(dirty) == "ABCD[0m E\tF\nG\nH\nI"


def test_nul_from_a_page_never_reaches_the_text(monkeypatch):
    original = reader.PdfReader

    class NulReader(original):
        @property
        def pages(self):
            pages = list(super().pages)
            for page in pages:
                page.extract_text = lambda *a, **k: "Invoice\x00 number\x00: A\x011"
            return pages

    monkeypatch.setattr(reader, "PdfReader", NulReader)
    assert extract_text(make_pdf(["x"])) == "Invoice number: A1"


def test_the_cap_truncates_a_long_text(monkeypatch):
    class Page:
        def extract_text(self):
            return "y" * (MAX_TEXT_CHARS // 2)

    class FakeReader:
        is_encrypted = False
        pages = [Page()] * MAX_PAGES

        def __init__(self, stream):
            pass

    monkeypatch.setattr(reader, "PdfReader", FakeReader)
    assert len(extract_text(b"%PDF-1.7 fake")) == MAX_TEXT_CHARS
