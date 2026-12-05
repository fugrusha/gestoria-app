"""The one place that touches a PDF: bytes in, sanitised text out, typed errors for everything unreadable.

Nothing here logs: the text and the file belong to the user and never reach a log."""

import unicodedata
from io import BytesIO

from pypdf import PdfReader

from app.core.expense_pdf import MAX_PAGES, MAX_TEXT_CHARS, ExpensePdfErrorCode
from app.services.expense_pdf.parsing import cap_runs

PDF_HEADER = b"%PDF-"


class ExpensePdfError(Exception):
    """A document the import refuses; `code` is the stable error code, `message` the English reason."""

    code: ExpensePdfErrorCode
    message: str

    def __init__(self) -> None:
        super().__init__(self.message)


class NotAPdf(ExpensePdfError):
    code = ExpensePdfErrorCode.NOT_A_PDF
    message = "The file is not a PDF"


class TooManyPages(ExpensePdfError):
    code = ExpensePdfErrorCode.TOO_MANY_PAGES
    message = f"The document has more than {MAX_PAGES} pages and is too long to import"


class NoText(ExpensePdfError):
    code = ExpensePdfErrorCode.NO_TEXT
    message = "The PDF has no readable text; scans and photos are not supported"


class Unreadable(ExpensePdfError):
    code = ExpensePdfErrorCode.UNREADABLE
    message = "The PDF is encrypted or damaged and cannot be read"


def sanitise(text: str) -> str:
    """Keep printable text, `\\n`, `\\t` and ordinary spaces: NUL and every other control character, and lone
    surrogates (which would break JSON), are removed. Carriage returns, vertical tabs and form feeds are line breaks.
    Long runs of blanks and of blank lines are capped (`cap_runs`) so no pattern can be made slow with them."""
    text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\x0b", "\n").replace("\x0c", "\n")
    kept = "".join(c for c in text if c in "\n\t" or unicodedata.category(c) not in ("Cc", "Cs"))
    return cap_runs(kept)


def extract_text(content: bytes) -> str:
    """The sanitised text of a PDF, read in `pypdf`'s default mode, cut at `MAX_TEXT_CHARS`."""
    if not content.startswith(PDF_HEADER):
        raise NotAPdf
    try:
        reader = PdfReader(BytesIO(content))
        if reader.is_encrypted:
            raise Unreadable
        pages = reader.pages
        if len(pages) > MAX_PAGES:
            raise TooManyPages
        chunks: list[str] = []
        held = 0
        for page in pages:
            chunk = sanitise(page.extract_text() or "")
            chunks.append(chunk)
            held += len(chunk) + 1
            if held >= MAX_TEXT_CHARS:
                break
    except ExpensePdfError:
        raise
    except Exception:  # noqa: BLE001 - pypdf raises anything for a damaged file, and none of it may become a 500
        raise Unreadable from None

    text = "\n".join(chunks)[:MAX_TEXT_CHARS]
    if not text.strip():
        raise NoText
    return text
