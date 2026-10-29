from decimal import Decimal

import pytest

from app.core.money import money


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("0.005", "0.01"),
        ("0.015", "0.02"),
        ("0.025", "0.03"),
        ("0.004", "0.00"),
        ("-0.005", "-0.01"),
        ("10.00", "10.00"),
        ("10", "10.00"),
    ],
)
def test_money_rounds_half_up(value, expected):
    assert money(Decimal(value)) == Decimal(expected)
    assert str(money(Decimal(value))) == expected
