"""The parsing primitives, table-driven with every example of the spec's scenarios and the change's tasks."""

from datetime import date
from decimal import Decimal

import pytest

from app.services.expense_pdf.parsing import (
    check_totals,
    find_date,
    normalise_tax_id,
    parse_amount,
    parse_date,
    read_amount,
)


@pytest.mark.parametrize(
    ("printed", "expected"),
    [
        ("1.234,56", "1234.56"),
        ("1,234.56", "1234.56"),
        ("10 375,80", "10375.80"),
        ("10 375,80", "10375.80"),
        ("10 375,80", "10375.80"),
        ("16,00 €", "16.00"),
        ("$20.00", "20.00"),
        ("€264.45", "264.45"),
        ("EUR 170.00", "170.00"),
        ("170.00 USD", "170.00"),
        ("US$20.00", "20.00"),
        ("1.234.567,89", "1234567.89"),
        ("1,234,567.89", "1234567.89"),
        ("1234,56", "1234.56"),
        ("1234", "1234.00"),
        ("0,50", "0.50"),
        ("20.5", "20.50"),
        ("1.234.567", "1234567.00"),
        ("1,234", "1234.00"),
        ("1.234", "1234.00"),
    ],
)
def test_parse_amount(printed, expected):
    assert parse_amount(printed) == Decimal(expected)


@pytest.mark.parametrize(
    "printed",
    ["1,234.567", "1.234,567", "abc", "", "€", "twenty", "-5,00", "1,23,456.78", "0,123", "1234.567", "1,23 4", "12..5", "20."],
)
def test_parse_amount_refuses(printed):
    assert parse_amount(printed) is None


@pytest.mark.parametrize(("printed", "ambiguous"), [("1,234", True), ("1.234", True), ("1,234.00", False), ("12,50", False), ("1.234.567", False)])
def test_a_single_separator_with_three_digits_is_flagged_ambiguous(printed, ambiguous):
    assert read_amount(printed).ambiguous is ambiguous


@pytest.mark.parametrize(
    ("printed", "expected"),
    [
        ("22/10/2026", date(2026, 10, 22)),
        ("07.04.2026", date(2026, 4, 7)),
        ("17.11.25", date(2025, 11, 17)),
        ("03-06-2026", date(2026, 6, 3)),
        ("2026-10-22", date(2026, 10, 22)),
        ("November 4, 2026", date(2026, 11, 4)),
        ("03 June 2026", date(2026, 6, 3)),
        ("Sun, 9 Nov 2025", date(2025, 11, 9)),
        ("Nov 4th, 2026", date(2026, 11, 4)),
        ("4 de noviembre de 2026", date(2026, 11, 4)),
        ("  22/10/2026  ", date(2026, 10, 22)),
    ],
)
def test_parse_date(printed, expected):
    assert parse_date(printed) == expected


@pytest.mark.parametrize(
    "printed", ["November 2026", "Nov 2026", "10/2026", "31/02/2026", "2026", "yesterday", "", "32.01.2026", "Foo 4, 2026"]
)
def test_parse_date_refuses(printed):
    assert parse_date(printed) is None


def test_find_date_takes_the_first_valid_date_in_a_line():
    assert find_date("Issued on 22/10/2026 at 14:30") == date(2026, 10, 22)
    assert find_date("Foo 4, 2026 then March 5, 2026") == date(2026, 3, 5)
    assert find_date("no date here 1.234,56") is None


@pytest.mark.parametrize(
    ("printed", "expected"),
    [
        ("B12345674", "B12345674"),
        ("b-123.456 74", "B12345674"),
        ("ES B12345674", "B12345674"),
        ("esb12345674", "B12345674"),
        ("12345678Z", "12345678Z"),
        ("ES12345678Z", "12345678Z"),
        ("DE 123 456 789", "123456789"),
        ("EL123456789", "123456789"),
        ("X1234567L", "X1234567L"),
        ("IE6388047V", "6388047V"),
        ("US123456", "US123456"),
    ],
)
def test_normalise_tax_id(printed, expected):
    assert normalise_tax_id(printed) == expected


@pytest.mark.parametrize(
    ("base", "iva", "total", "expected"),
    [
        ("13.23", "2.77", "16.00", True),
        ("264.45", "55.54", "319.99", True),
        ("100.00", "21.00", "121.00", True),
        ("100.00", "21.00", "121.02", True),
        ("100.00", "21.00", "120.98", True),
        ("100.00", "21.00", "121.03", False),
        ("100.00", "21.00", "130.00", False),
        ("0.00", "0.00", "0.00", True),
    ],
)
def test_check_totals(base, iva, total, expected):
    assert check_totals(Decimal(base), Decimal(iva), Decimal(total)) is expected
