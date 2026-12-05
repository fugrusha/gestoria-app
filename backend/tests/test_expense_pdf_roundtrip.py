"""A draft the user has not touched must be saveable: every recognizer's resolved values, completed with what a draft
never fills (category, a date, a base), validate as an `ExpenseCreate`. A country that would make the save fail on the
provider's VAT prefix is dropped to `missing` and the tax id stays."""

from datetime import date
from decimal import Decimal

import pytest

from app.core.expense_pdf import DraftDocumentKind, DraftFieldState
from app.schemas.expense import ExpenseCreate
from app.services.expense_pdf.draft import resolve
from app.services.expense_pdf.model import FieldValue, ParsedDocument, RecognizerContext
from app.services.expense_pdf.registry import recognize
from tests import test_expense_pdf_notices as notices
from tests import test_expense_pdf_providers as providers

CONTEXT = RecognizerContext(entity_tax_id="12345678Z")

FIXTURES = {
    "anthropic": providers.ANTHROPIC,
    "openai": providers.OPENAI,
    "apple": providers.APPLE,
    "digi": providers.DIGI,
    "expreshub": providers.EXPRESHUB,
    "ucbi": providers.UCBI,
    "market_a": providers.MARKET_A,
    "market_b": providers.MARKET_B,
    "market_a_germany": providers.MARKET_A.replace("details：CN", "details：DE"),
    "sanitas": notices.SANITAS,
    "santander": notices.SANTANDER,
    "caixabank": notices.CAIXABANK,
}


def _saveable(values: dict) -> ExpenseCreate:
    """What the user adds on the form: a category, a date, a name and the amounts a draft left out."""
    data = {k: v for k, v in values.items() if v is not None}
    data.setdefault("category", "629")
    data.setdefault("provider_name", "Provider")
    data.setdefault("expense_date", date(2026, 1, 15))
    if data.get("currency") == "USD" or getattr(data.get("currency"), "value", None) == "USD":
        data.pop("base_amount", None)
        data.setdefault("original_amount", Decimal("20.00"))
        data.update(exchange_rate="1.0840", exchange_rate_date=date(2026, 1, 14), exchange_rate_source="manual")
    else:
        data.pop("currency", None)
        data.setdefault("base_amount", Decimal("10.00"))
    return ExpenseCreate(**data)


@pytest.mark.parametrize("name", list(FIXTURES))
def test_every_recognizers_resolved_draft_validates_as_an_expense(name):
    document = recognize(FIXTURES[name], CONTEXT)
    assert document.recognizer != "generic", name

    values, marks = resolve(document, None)

    expense = _saveable(values)  # does not raise
    if name == "sanitas":
        assert (expense.operation_type, expense.iva_rate) == ("exempt", Decimal("0.00"))
    if name in ("santander", "caixabank"):
        assert (expense.operation_type, expense.iva_rate) == ("non_subject", Decimal("0.00"))
    # A value that is still there is a value the draft states; a dropped one says so.
    assert (marks["provider_country"].state is DraftFieldState.MISSING) == ("provider_country" not in values)


def test_the_marketplace_layout_with_an_eu_address_country_and_a_foreign_tax_id_drops_the_country():
    assert FIXTURES["market_a_germany"] != providers.MARKET_A
    document = recognize(FIXTURES["market_a_germany"], CONTEXT)
    assert document.values["provider_country"].value == "DE"  # the recognizer read it, the draft refuses to pass it on

    values, marks = resolve(document, None)

    assert "provider_country" not in values and marks["provider_country"].state is DraftFieldState.MISSING
    assert values["provider_tax_id"] == "N0000001A"


def test_an_unchanged_draft_keeps_a_matching_country():
    values, marks = resolve(recognize(providers.ANTHROPIC, CONTEXT), None)

    assert values["provider_country"] == "IE" and values["provider_tax_id"] == "IE0000000XX"
    assert marks["provider_country"].state is DraftFieldState.SUGGESTED


def test_a_suggested_country_that_disagrees_with_the_printed_tax_id_is_dropped_and_the_id_kept():
    # The OSS number is printed `EU...` beside a recognizer constant `IE`: saving that pair would be a 422.
    document = ParsedDocument(
        "stub",
        DraftDocumentKind.INVOICE,
        {"provider_tax_id": FieldValue("EU000000000")},
        constants={"provider_name": "Stub Ltd", "provider_country": "IE"},
    )

    values, marks = resolve(document, None)

    assert "provider_country" not in values
    assert marks["provider_country"].state is DraftFieldState.MISSING
    assert values["provider_tax_id"] == "EU000000000" and marks["provider_tax_id"].state is DraftFieldState.FOUND
    assert values["provider_name"] == "Stub Ltd"
    _saveable(values)


def test_a_found_country_that_disagrees_with_the_tax_id_is_dropped_too_and_no_new_warning_appears():
    document = ParsedDocument(
        "stub",
        DraftDocumentKind.INVOICE,
        {"provider_tax_id": FieldValue("FR12345678901"), "provider_country": FieldValue("DE")},
    )

    values, marks = resolve(document, None)

    assert "provider_country" not in values and marks["provider_country"].state is DraftFieldState.MISSING
    assert values["provider_tax_id"] == "FR12345678901"
    assert document.warnings == []


def test_a_country_outside_the_eu_or_spain_is_never_dropped():
    for country, tax_id in (("US", "EU000000000"), ("ES", "ESB12345674"), ("CN", "N0000001A")):
        document = ParsedDocument(
            "stub",
            DraftDocumentKind.INVOICE,
            {"provider_tax_id": FieldValue(tax_id)},
            constants={"provider_country": country},
        )
        values, marks = resolve(document, None)

        assert values["provider_country"] == country
        assert marks["provider_country"].state is DraftFieldState.SUGGESTED


def test_a_country_alone_without_a_tax_id_is_kept():
    document = ParsedDocument("stub", DraftDocumentKind.INVOICE, constants={"provider_country": "IE"})

    values, _ = resolve(document, None)

    assert values["provider_country"] == "IE"
