from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.schemas.expense import ExpenseCreate, ExpenseUpdate

EUR_EXPENSE = {
    "category": "6297",
    "provider_name": "Service provider",
    "expense_date": "2026-11-16",
    "base_amount": "100.00",
}
USD_EXPENSE = {
    **{key: value for key, value in EUR_EXPENSE.items() if key != "base_amount"},
    "currency": "USD",
    "original_amount": "1000.00",
    "exchange_rate": "1.0840",
    "exchange_rate_date": "2026-11-13",
    "exchange_rate_source": "ecb",
}
FOREIGN_FIELDS = ("original_amount", "exchange_rate", "exchange_rate_date", "exchange_rate_source")


def test_legacy_eur_create_still_requires_a_base_and_defaults_to_eur():
    expense = ExpenseCreate.model_validate(EUR_EXPENSE)
    assert expense.currency == "EUR"
    assert expense.base_amount == Decimal("100.00")
    assert all(getattr(expense, field) is None for field in FOREIGN_FIELDS)

    with pytest.raises(ValidationError):
        ExpenseCreate.model_validate({key: value for key, value in EUR_EXPENSE.items() if key != "base_amount"})


def test_usd_create_accepts_a_complete_snapshot_without_a_euro_base():
    expense = ExpenseCreate.model_validate(USD_EXPENSE)
    assert expense.base_amount is None
    assert expense.original_amount == Decimal("1000.00")
    assert expense.exchange_rate == Decimal("1.0840")
    assert expense.model_dump(mode="json")["exchange_rate"] == "1.0840"


@pytest.mark.parametrize("field", FOREIGN_FIELDS)
@pytest.mark.parametrize("missing", [False, True])
def test_usd_create_requires_each_snapshot_value(field, missing):
    payload = {**USD_EXPENSE, field: None}
    if missing:
        del payload[field]
    with pytest.raises(ValidationError):
        ExpenseCreate.model_validate(payload)


@pytest.mark.parametrize("field", FOREIGN_FIELDS)
def test_eur_create_refuses_each_non_null_foreign_field(field):
    with pytest.raises(ValidationError):
        ExpenseCreate.model_validate({**EUR_EXPENSE, field: USD_EXPENSE[field]})


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("original_amount", "0"),
        ("original_amount", "-1"),
        ("original_amount", "1.001"),
        ("original_amount", "10000000000.00"),
        ("original_amount", "NaN"),
        ("exchange_rate", "0"),
        ("exchange_rate", "-1"),
        ("exchange_rate", "1.084000001"),
        ("exchange_rate", "Infinity"),
        ("exchange_rate_source", "bde"),
        ("exchange_rate_date", "2026-02-30"),
    ],
)
def test_create_and_patch_reject_invalid_snapshot_fields(field, value):
    with pytest.raises(ValidationError):
        ExpenseCreate.model_validate({**USD_EXPENSE, field: value})
    with pytest.raises(ValidationError):
        ExpenseUpdate.model_validate({field: value})


@pytest.mark.parametrize("currency", ["GBP", "usd", "EURO", "", None])
def test_create_and_patch_reject_unsupported_or_null_currency(currency):
    with pytest.raises(ValidationError):
        ExpenseCreate.model_validate({**EUR_EXPENSE, "currency": currency})
    with pytest.raises(ValidationError):
        ExpenseUpdate.model_validate({"currency": currency})


@pytest.mark.parametrize("payload", [EUR_EXPENSE, USD_EXPENSE])
def test_explicit_null_base_is_not_a_valid_create_or_patch(payload):
    with pytest.raises(ValidationError):
        ExpenseCreate.model_validate({**payload, "base_amount": None})
    with pytest.raises(ValidationError):
        ExpenseUpdate.model_validate({"base_amount": None})


def test_usd_create_refuses_a_supplied_euro_base():
    with pytest.raises(ValidationError):
        ExpenseCreate.model_validate({**USD_EXPENSE, "base_amount": "922.51"})
