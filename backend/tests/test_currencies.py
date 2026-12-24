from decimal import Decimal

import pytest

from app.core.currencies import (
    SUPPORTED_FOREIGN,
    Currency,
    ExchangeRateSource,
    convert_to_euros,
    rate_text,
)


@pytest.mark.parametrize(
    ("amount", "rate", "expected"),
    [
        ("1000.00", "1.0840", "922.51"),
        ("2000.00", "1.0840", "1845.02"),
        ("1000.00", "1.1000", "909.09"),
        # Exactly half a cent rounds up, not to even.
        ("0.01", "2", "0.01"),
        ("0.03", "2", "0.02"),
        # All five decimals of the rate count: 1000 / 1.08475 = 921.8714...
        ("1000.00", "1.08475", "921.87"),
        ("1000.00", "1.08400000", "922.51"),
    ],
)
def test_convert_to_euros_divides_and_rounds_once_half_up(amount, rate, expected):
    assert convert_to_euros(Decimal(amount), Decimal(rate)) == Decimal(expected)


def test_a_five_decimal_rate_is_not_rounded_before_dividing():
    assert convert_to_euros(Decimal("1000.00"), Decimal("1.08475")) != convert_to_euros(Decimal("1000.00"), Decimal("1.0848"))


def test_only_usd_is_supported_and_sources_are_ecb_and_manual():
    assert SUPPORTED_FOREIGN == ("USD",)
    assert {s.value for s in ExchangeRateSource} == {"ecb", "manual"}


def test_currencies_are_the_euro_and_the_foreign_ones():
    assert {c.value for c in Currency} == {"EUR", "USD"}


@pytest.mark.parametrize(
    ("rate", "expected"),
    [("1.08400000", "1.0840"), ("1.1", "1.1000"), ("1.08475000", "1.08475"), ("2", "2.0000")],
)
def test_rate_text_keeps_four_decimals_and_every_digit(rate, expected):
    assert rate_text(Decimal(rate)) == expected
