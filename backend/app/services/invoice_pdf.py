"""The PDF invoice of an income: a pure function of the income and its entity.

Layout follows the owner's spreadsheet invoice (issuer and client blocks, number and date, payment by bank
transfer, one line, totals, notes) with English labels. Amounts and dates keep the template's Spanish formats.
The figures are the ones the income already computes; nothing is recalculated here. An income in a foreign currency
is printed in that currency (its `original_*` figures), and a taxable one also states the IVA cuota in euros, the
figure the 303 reads, and the rate with its date and source. Everything the user typed
(names, addresses, description, notes) is printed as entered, in a bundled Unicode font so any script renders.
"""

import logging
from decimal import Decimal
from pathlib import Path

from fpdf import FPDF
from fpdf.enums import Align, TableBordersLayout, TableCellFillMode
from fpdf.fonts import FontFace

from app.core.currencies import ExchangeRateSource
from app.core.formatting import format_amount, format_date, format_iban, format_rate
from app.core.operations import NO_IVA_OPERATIONS
from app.models.entity import LegalEntity
from app.models.income import Income

FONT_DIR = Path(__file__).resolve().parent.parent / "assets" / "fonts"
FONT = "NotoSans"

NAVY = (0, 32, 96)
GREY = (230, 230, 230)
WHITE = (255, 255, 255)
BLACK = (0, 0, 0)

MARGIN = 15
PAGE_WIDTH = 210 - 2 * MARGIN
LINE = 4.6
SMALL = 8.5
BODY = 9.5

# Missing glyphs (a script the font lacks) are drawn as the font's blank glyph; fpdf2 warns about each one, which
# would flood the log for a single client name.
logging.getLogger("fpdf.output").setLevel(logging.ERROR)
logging.getLogger("fpdf.fonts").setLevel(logging.ERROR)


def _rate(value: Decimal) -> str:
    """21.00 -> '21', 7.50 -> '7,5': a percentage as people write it."""
    return f"{value.normalize():f}".replace(".", ",")


def _text(value: str | None) -> str:
    return (value or "").replace("\r\n", "\n").replace("\r", "\n").strip()


def _new_pdf(income: Income, entity: LegalEntity) -> FPDF:
    pdf = FPDF(orientation="P", unit="mm", format="A4")
    pdf.set_margins(MARGIN, MARGIN, MARGIN)
    pdf.set_auto_page_break(auto=True, margin=MARGIN)
    pdf.add_font(FONT, "", str(FONT_DIR / "NotoSans-Regular.ttf"))
    pdf.add_font(FONT, "B", str(FONT_DIR / "NotoSans-Bold.ttf"))
    pdf.set_title(f"Invoice {income.invoice_number}")
    pdf.set_author(entity.name)
    pdf.set_creator("Gestoria App")
    pdf.add_page()
    pdf.set_text_color(*NAVY)
    return pdf


def _party_rows(rows: list[tuple[str, str]]) -> list[tuple[str, str]]:
    """Optional values that are empty are left out, not printed as blanks."""
    return [(label, value) for label, value in rows if value]


def _party_box(pdf: FPDF, x: float, y: float, width: float, role: str, name: str, rows: list[tuple[str, str]]) -> float:
    """A bordered block: a grey header row with the role and the name, then label/value lines. Returns its height."""
    label_w = 22
    inner = 2
    value_w = width - label_w - 2 * inner

    pdf.set_font(FONT, "B", BODY + 1)
    head_lines = pdf.multi_cell(width - 2 * inner - 28, LINE + 1, name, dry_run=True, output="LINES") or [""]
    head_h = len(head_lines) * (LINE + 1) + 2

    pdf.set_font(FONT, "", SMALL)
    heights = [max(len(pdf.multi_cell(value_w, LINE, value, dry_run=True, output="LINES")), 1) * LINE for _, value in rows]
    body_h = sum(heights) + 2

    pdf.set_fill_color(*GREY)
    pdf.rect(x, y, width, head_h, style="F")
    pdf.set_font(FONT, "B", SMALL)
    pdf.set_xy(x + inner, y + 1)
    pdf.cell(28, LINE + 1, role)
    pdf.set_font(FONT, "B", BODY + 1)
    pdf.set_xy(x + inner + 28, y + 1)
    pdf.multi_cell(width - 2 * inner - 28, LINE + 1, name, align="L")

    cursor = y + head_h + 1
    for (label, value), height in zip(rows, heights, strict=True):
        pdf.set_font(FONT, "B", SMALL)
        pdf.set_xy(x + inner, cursor)
        pdf.cell(label_w, LINE, label)
        pdf.set_font(FONT, "", SMALL)
        pdf.set_xy(x + inner + label_w, cursor)
        pdf.multi_cell(value_w, LINE, value, align="L")
        cursor += height

    return head_h + body_h


def _frame(pdf: FPDF, x: float, y: float, width: float, height: float) -> None:
    pdf.set_draw_color(*BLACK)
    pdf.set_line_width(0.6)
    pdf.rect(x, y, width, height)
    pdf.set_line_width(0.2)


def _parties(pdf: FPDF, income: Income, entity: LegalEntity) -> None:
    gap = 0
    width = PAGE_WIDTH / 2 - gap
    y = pdf.get_y()

    issuer = _party_rows(
        [
            ("Address", _text(entity.address)),
            ("Tax ID", _text(entity.nif)),
            ("VAT no.", f"ES{_text(entity.nif)}"),
            ("Phone", _text(entity.phone)),
            ("E-mail", _text(entity.email)),
        ]
    )
    client = _party_rows(
        [
            ("Address", _text(income.client_address)),
            ("Country", _text(income.client_country)),
            ("Tax ID", _text(income.client_tax_id)),
        ]
    )

    # Measure both, draw both frames at the taller height so the pair lines up.
    scratch = _new_pdf(income, entity)
    left_h = _party_box(scratch, MARGIN, 0, width, "Issuer", _text(entity.name), issuer)
    right_h = _party_box(scratch, MARGIN + width, 0, width, "Client", _text(income.client_name), client)
    height = max(left_h, right_h)

    _party_box(pdf, MARGIN, y, width, "Issuer", _text(entity.name), issuer)
    _party_box(pdf, MARGIN + width, y, width, "Client", _text(income.client_name), client)
    _frame(pdf, MARGIN, y, width, height)
    _frame(pdf, MARGIN + width, y, width, height)
    pdf.set_y(y + height + 6)


def _number_and_date(pdf: FPDF, income: Income) -> None:
    half = PAGE_WIDTH / 2
    head = FontFace(emphasis="BOLD", color=NAVY, fill_color=GREY)
    with pdf.table(
        col_widths=(half, half),
        text_align=("LEFT", "LEFT"),
        headings_style=head,
        borders_layout=TableBordersLayout.HORIZONTAL_LINES,
        line_height=LINE + 1,
        padding=1.2,
        cell_fill_color=WHITE,
        cell_fill_mode=TableCellFillMode.ALL,
    ) as table:
        table.row(["Invoice no.", "Date"])
        row = table.row()
        row.cell(_text(income.invoice_number), style=FontFace(emphasis="BOLD"))
        row.cell(format_date(income.issue_date), style=FontFace(emphasis="BOLD"))
    pdf.ln(5)


def _payment(pdf: FPDF, income: Income) -> None:
    """The IBAN the income itself holds, in groups of four. Not the entity's accounts: where to pay is part of what
    the invoice said when it was made, so editing or deleting an account does not rewrite it."""
    iban = _text(income.payment_iban)
    if not iban:
        return
    half = PAGE_WIDTH / 2
    head = FontFace(emphasis="BOLD", color=NAVY, fill_color=GREY)
    with pdf.table(
        col_widths=(half, half),
        text_align=("LEFT", "LEFT"),
        headings_style=head,
        borders_layout=TableBordersLayout.HORIZONTAL_LINES,
        line_height=LINE + 1,
        padding=1.2,
        cell_fill_color=WHITE,
        cell_fill_mode=TableCellFillMode.ALL,
    ) as table:
        table.row(["Payment", ""])
        row = table.row()
        row.cell("Bank transfer", style=FontFace(emphasis="BOLD"))
        row.cell("")
        row = table.row()
        row.cell("IBAN")
        row.cell(format_iban(iban))
    pdf.ln(5)


def _invoice_amounts(income: Income) -> tuple[Decimal, Decimal, Decimal, Decimal]:
    """Subtotal, VAT, withholding and total as printed: the invoice currency for a foreign income, euros otherwise."""
    if income.is_foreign:
        return (
            income.original_amount,
            income.original_iva_amount,
            income.original_irpf_withholding_amount,
            income.original_total_amount,
        )
    return income.base_amount, income.iva_amount, income.irpf_withholding_amount, income.total_amount


def _line_item(pdf: FPDF, income: Income) -> None:
    head = FontFace(emphasis="BOLD", color=NAVY, fill_color=GREY)
    with pdf.table(
        col_widths=(22, 88, 35, 35),
        text_align=("CENTER", "LEFT", "CENTER", "CENTER"),
        headings_style=head,
        borders_layout=TableBordersLayout.ALL,
        line_height=LINE + 1,
        padding=1.5,
        cell_fill_color=WHITE,
        cell_fill_mode=TableCellFillMode.ALL,
    ) as table:
        currency = income.currency if income.is_foreign else "EUR"
        subtotal = _invoice_amounts(income)[0]
        table.row(["Quantity", "Description", f"Price, {currency}", f"Total, {currency}"])
        row = table.row()
        row.cell("1")
        row.cell(_text(income.description))
        row.cell(format_amount(subtotal))
        row.cell(format_amount(subtotal))


def _totals(pdf: FPDF, income: Income) -> None:
    """Subtotal, VAT, withholding, total. A taxable income prints its rate and amount (a 0 % rate is a real taxable
    rate); exempt, non-subject and reverse charge print neither, whatever rate is stored."""
    bold = FontFace(emphasis="BOLD", color=NAVY, fill_color=GREY)
    currency = income.currency if income.is_foreign else "EUR"
    subtotal, iva, withholding, total = _invoice_amounts(income)
    rows: list[tuple[str, str]] = [("Subtotal", format_amount(subtotal))]
    if income.operation_type in NO_IVA_OPERATIONS:
        rows.append(("VAT not applicable", ""))
    else:
        rows.append((f"VAT {_rate(income.iva_rate)} %", format_amount(iva)))
    if income.irpf_withholding_rate > 0:
        rows.append((f"IRPF withholding {_rate(income.irpf_withholding_rate)} %", format_amount(-withholding)))
    rows.append((f"TOTAL, {currency}", format_amount(total)))

    pdf.ln(1)
    with pdf.table(
        col_widths=(52, 35),
        width=87,
        align=Align.R,
        text_align=("LEFT", "RIGHT"),
        first_row_as_headings=False,
        borders_layout=TableBordersLayout.ALL,
        line_height=LINE + 1,
        padding=1.2,
        cell_fill_color=WHITE,
        cell_fill_mode=TableCellFillMode.ALL,
    ) as table:
        for index, (label, value) in enumerate(rows):
            last = index == len(rows) - 1
            row = table.row(style=bold if last else None)
            row.cell(label, style=FontFace(emphasis="BOLD") if not last else None)
            row.cell(value)


def _euro_cuota_and_rate(pdf: FPDF, income: Income) -> None:
    """RFACT art. 12: a taxable invoice in a foreign currency states the IVA cuota in euros and the rate used. The
    cuota is the stored euro one (what the 303 reads), which can differ by a cent from the VAT line above. Exempt,
    non-subject and reverse-charge invoices have no cuota, so they print neither line. The source is named as it is:
    an ECB reference rate, or a rate the user entered; never a Banco de España rate."""
    if not income.is_foreign or income.operation_type in NO_IVA_OPERATIONS:
        return
    pdf.ln(2)
    with pdf.table(
        col_widths=(52, 35),
        width=87,
        align=Align.R,
        text_align=("LEFT", "RIGHT"),
        first_row_as_headings=False,
        borders_layout=TableBordersLayout.ALL,
        line_height=LINE + 1,
        padding=1.2,
        cell_fill_color=WHITE,
        cell_fill_mode=TableCellFillMode.ALL,
    ) as table:
        row = table.row()
        row.cell("VAT amount, EUR", style=FontFace(emphasis="BOLD"))
        row.cell(format_amount(income.iva_amount))

    source = "rate entered manually" if income.exchange_rate_source == ExchangeRateSource.MANUAL else "ECB reference rate"
    pdf.ln(1.5)
    pdf.set_font(FONT, "", SMALL)
    pdf.multi_cell(
        0,
        LINE,
        f"Exchange rate: 1 EUR = {format_rate(income.exchange_rate)} {income.currency} "
        f"({source}, {format_date(income.exchange_rate_date)})",
        align="R",
        new_x="LMARGIN",
        new_y="NEXT",
    )


def _notes(pdf: FPDF, income: Income) -> None:
    notes = _text(income.notes)
    if not notes:
        return
    pdf.ln(6)
    pdf.set_font(FONT, "B", SMALL)
    pdf.cell(0, LINE, "Notes", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font(FONT, "", SMALL)
    pdf.multi_cell(0, LINE, notes, align="L", new_x="LMARGIN", new_y="NEXT")


def _rectification(pdf: FPDF, income: Income, rectified: Income) -> None:
    """RFACT art. 15: a rectificativa identifies the invoice it corrects and says why."""
    pdf.set_font(FONT, "B", SMALL)
    pdf.multi_cell(
        0,
        LINE,
        f"Rectifies invoice no. {_text(rectified.invoice_number)} of {format_date(rectified.issue_date)}. "
        "The amounts below are the differences from that invoice.",
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.set_font(FONT, "", SMALL)
    pdf.multi_cell(
        0, LINE, f"Reason: {_text(income.rectification_reason)}", align="L", new_x="LMARGIN", new_y="NEXT"
    )
    pdf.ln(4)


def render_invoice(income: Income, entity: LegalEntity, rectified: Income | None = None) -> bytes:
    pdf = _new_pdf(income, entity)

    pdf.set_font(FONT, "B", 18)
    title = "INVOICE" if rectified is None else "CORRECTIVE INVOICE (FACTURA RECTIFICATIVA)"
    pdf.cell(0, 12, title, align="C", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)

    pdf.set_font(FONT, "", BODY)
    _parties(pdf, income, entity)
    pdf.set_font(FONT, "", BODY)
    _number_and_date(pdf, income)
    if rectified is not None:
        _rectification(pdf, income, rectified)
    pdf.set_font(FONT, "", BODY)
    _payment(pdf, income)
    pdf.set_font(FONT, "", BODY)
    _line_item(pdf, income)
    pdf.set_font(FONT, "", BODY)
    _totals(pdf, income)
    _euro_cuota_and_rate(pdf, income)
    _notes(pdf, income)

    return bytes(pdf.output())
