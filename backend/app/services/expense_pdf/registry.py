"""The recognizer registry: which layout reads a document.

Adding a recognizer is one self-contained module in this package that implements `Recognizer` (`model.py`) plus one
entry in the list of its group below; the endpoint and `draft.py` are untouched. The groups are tried in this fixed
order and the first recognizer whose `matches` fingerprint is true claims the document:

1. issued-invoice detectors (an invoice the entity itself issued is never a gasto),
2. provider recognizers (a fingerprint that is the provider's own identity),
3. notice recognizers (payment notices and bank advices),
4. the generic fallback, which claims anything.
"""

import logging

from app.core.expense_pdf import DraftDocumentKind
from app.services.expense_pdf.generic import GenericRecognizer
from app.services.expense_pdf.issued import OwnInvoiceDetector, TemplateInvoiceDetector
from app.services.expense_pdf.marketplace import MarketplaceSellerRecognizer
from app.services.expense_pdf.model import ParsedDocument, Recognizer, RecognizerContext
from app.services.expense_pdf.notices import SanitasRecognizer, TgssRecognizer
from app.services.expense_pdf.providers import (
    AnthropicRecognizer,
    AppleRecognizer,
    DigiRecognizer,
    ExpresHubRecognizer,
    OpenAIRecognizer,
    UcbiRecognizer,
)
from app.services.expense_pdf.parsing import cap_runs

logger = logging.getLogger(__name__)

ISSUED_INVOICE_DETECTORS: list[Recognizer] = [OwnInvoiceDetector(), TemplateInvoiceDetector()]
# The marketplace layout is last: its fingerprint is a layout, the others are a provider's own name.
PROVIDER_RECOGNIZERS: list[Recognizer] = [
    AnthropicRecognizer(),
    OpenAIRecognizer(),
    AppleRecognizer(),
    DigiRecognizer(),
    ExpresHubRecognizer(),
    UcbiRecognizer(),
    MarketplaceSellerRecognizer(),
]
NOTICE_RECOGNIZERS: list[Recognizer] = [SanitasRecognizer(), TgssRecognizer()]
GENERIC = GenericRecognizer()


def ordered_recognizers() -> list[Recognizer]:
    return [*ISSUED_INVOICE_DETECTORS, *PROVIDER_RECOGNIZERS, *NOTICE_RECOGNIZERS]


def recognize(text: str, context: RecognizerContext) -> ParsedDocument:
    """Parse `text` with the first recognizer that claims it, else with the generic fallback.

    A recognizer that raises is skipped (the failure is logged by recognizer id and exception class only: nothing
    the document says may reach a log), so a layout change degrades to the generic reading and never to a 500. The
    generic reading is guarded the same way: if it raises too, the answer is an empty `unknown` document."""
    text = cap_runs(text)
    for recognizer in ordered_recognizers():
        try:
            if recognizer.matches(text, context):
                return recognizer.parse(text, context)
        except Exception as error:  # noqa: BLE001 - one broken recognizer must not take the import down
            logger.warning("expense pdf recognizer %s failed (%s)", recognizer.id, type(error).__name__)
    try:
        return GENERIC.parse(text, context)
    except Exception as error:  # noqa: BLE001 - the last reader must not take the import down either
        logger.warning("expense pdf recognizer %s failed (%s)", GENERIC.id, type(error).__name__)
        return ParsedDocument(GENERIC.id, DraftDocumentKind.UNKNOWN)
