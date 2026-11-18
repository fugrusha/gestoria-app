from datetime import date
from decimal import Decimal

import pytest

from app.core.formatting import format_amount, format_date, format_rate


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("855.00", "855,00"),
        ("1234.50", "1.234,50"),
        ("1000000.00", "1.000.000,00"),
        ("0.00", "0,00"),
        ("-150.00", "-150,00"),
        ("-1234.50", "-1.234,50"),
        ("0.5", "0,50"),
        ("12345678901.23", "12.345.678.901,23"),
        ("0.005", "0,01"),
    ],
)
def test_amounts_use_a_dot_for_thousands_and_a_comma_for_decimals(value, expected):
    assert format_amount(value) == expected
    assert format_amount(Decimal(value)) == expected


def test_amounts_are_exact_where_a_float_would_not_be():
    # float(9007199254740993.10) cannot hold this; the decimal route keeps every digit.
    assert format_amount("9007199254740993.10") == "9.007.199.254.740.993,10"


def test_date_is_day_month_year_with_dots():
    assert format_date(date(2026, 7, 31)) == "31.07.2026"
    assert format_date(date(2026, 1, 5)) == "05.01.2026"


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("1.08400000", "1,0840"),
        ("1.0840", "1,0840"),
        ("1.1", "1,1000"),
        ("2", "2,0000"),
        ("1.08475", "1,08475"),
        ("0.00000001", "0,00000001"),
    ],
)
def test_rate_has_a_comma_at_least_four_decimals_and_keeps_every_digit(value, expected):
    assert format_rate(Decimal(value)) == expected
    assert format_rate(value) == expected
