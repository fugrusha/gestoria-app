"""Synthetic PDFs for the gasto import tests: invented names, tax ids and amounts, never a real sample."""

from io import BytesIO

from fpdf import FPDF
from PIL import Image
from pypdf import PdfReader, PdfWriter

from app.services.invoice_pdf import FONT, FONT_DIR


def make_pdf(lines: list[str] | str, pages: int = 1) -> bytes:
    """A text PDF whose every page holds `lines` (a string is split on line breaks), one per row."""
    rows = lines.split("\n") if isinstance(lines, str) else lines
    pdf = FPDF()
    pdf.add_font(FONT, "", str(FONT_DIR / "NotoSans-Regular.ttf"))
    for _ in range(pages):
        pdf.add_page()
        pdf.set_font(FONT, "", 11)
        for row in rows:
            pdf.cell(0, 6, row, new_x="LMARGIN", new_y="NEXT")
    return bytes(pdf.output())


def image_only_pdf() -> bytes:
    """A page holding a picture and no text, like a scan."""
    pdf = FPDF()
    pdf.add_page()
    buffer = BytesIO()
    Image.new("RGB", (40, 40), "white").save(buffer, format="PNG")
    buffer.seek(0)
    pdf.image(buffer, x=10, y=10, w=40)
    return bytes(pdf.output())


def encrypted_pdf(content: bytes) -> bytes:
    writer = PdfWriter(clone_from=PdfReader(BytesIO(content)))
    writer.encrypt("owner-secret")
    out = BytesIO()
    writer.write(out)
    return out.getvalue()
