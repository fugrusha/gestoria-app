from datetime import date
from decimal import Decimal

import pytest

from app.core.amortization import AmortizationMethod
from app.services.amortization import year_to_date_amortization

MONTHLY = AmortizationMethod.MONTHLY
QUARTERLY = AmortizationMethod.QUARTERLY
FULL_YEAR = AmortizationMethod.FULL_YEAR


def amortization(method, year, quarter, *, acquired=date(2025, 8, 15), cost="1200.00", annual="300.00"):
    return year_to_date_amortization(
        acquired=acquired,
        cost=Decimal(cost),
        annual_amount=Decimal(annual),
        method=method,
        year=year,
        quarter=quarter,
    )


@pytest.mark.parametrize(
    ("method", "quarter", "expected"),
    [
        (MONTHLY, 2, "0.00"),
        (MONTHLY, 3, "50.00"),  # August and September: 2 of 12
        (MONTHLY, 4, "125.00"),  # August to December: 5 of 12
        (QUARTERLY, 2, "0.00"),
        (QUARTERLY, 3, "75.00"),
        (QUARTERLY, 4, "150.00"),
        (FULL_YEAR, 2, "0.00"),
        (FULL_YEAR, 3, "300.00"),
        (FULL_YEAR, 4, "300.00"),
    ],
)
def test_acquisition_year_follows_the_method(method, quarter, expected):
    assert amortization(method, 2025, quarter) == Decimal(expected)


@pytest.mark.parametrize("method", list(AmortizationMethod))
@pytest.mark.parametrize(("quarter", "expected"), [(1, "75.00"), (2, "150.00"), (3, "225.00"), (4, "300.00")])
def test_later_years_count_a_quarter_per_quarter_for_every_method(method, quarter, expected):
    assert amortization(method, 2026, quarter) == Decimal(expected)


@pytest.mark.parametrize("method", list(AmortizationMethod))
def test_nothing_before_the_quarter_of_acquisition(method):
    assert amortization(method, 2025, 1) == Decimal("0.00")
    assert amortization(method, 2025, 2) == Decimal("0.00")


@pytest.mark.parametrize("method", list(AmortizationMethod))
def test_nothing_in_a_year_before_acquisition(method):
    assert amortization(method, 2024, 4) == Decimal("0.00")


def test_acquisition_in_the_first_month_of_a_quarter_counts_the_whole_quarter_for_monthly():
    acquired = date(2025, 7, 1)

    assert amortization(MONTHLY, 2025, 3, acquired=acquired) == Decimal("75.00")


def test_acquisition_in_the_last_month_of_a_quarter_counts_one_month_for_monthly():
    acquired = date(2025, 9, 30)

    assert amortization(MONTHLY, 2025, 3, acquired=acquired) == Decimal("25.00")


def test_rounds_half_up_to_the_cent():
    acquired = date(2025, 12, 1)

    # 1 month of 12 of 100.00 is 8.333...
    assert amortization(MONTHLY, 2025, 4, acquired=acquired, annual="100.00") == Decimal("8.33")
    # 1 month of 12 of 0.06 is exactly half a cent
    assert amortization(MONTHLY, 2025, 4, acquired=acquired, annual="0.06") == Decimal("0.01")


def test_final_year_is_capped_by_what_remains_of_the_cost():
    # 125.00 in 2025 plus 300.00 in each of 2026-2028 leaves 175.00
    assert amortization(MONTHLY, 2029, 1) == Decimal("75.00")
    assert amortization(MONTHLY, 2029, 2) == Decimal("150.00")
    assert amortization(MONTHLY, 2029, 3) == Decimal("175.00")
    assert amortization(MONTHLY, 2029, 4) == Decimal("175.00")


def test_nothing_counts_once_the_cost_is_exhausted():
    for quarter in (1, 2, 3, 4):
        assert amortization(MONTHLY, 2030, quarter) == Decimal("0.00")
    assert amortization(MONTHLY, 2060, 4) == Decimal("0.00")


def test_cap_uses_the_methods_own_earlier_years():
    # full_year counts 300.00 in 2025 already, so 2028 is the last year: 300 * 4 = 1200
    assert amortization(FULL_YEAR, 2028, 4) == Decimal("300.00")
    assert amortization(FULL_YEAR, 2029, 1) == Decimal("0.00")


def test_zero_annual_amortization_counts_nothing():
    for method in AmortizationMethod:
        assert amortization(method, 2026, 4, annual="0.00") == Decimal("0.00")


def test_amortization_equal_to_cost_is_spent_in_one_year():
    assert amortization(FULL_YEAR, 2025, 4, cost="500.00", annual="500.00") == Decimal("500.00")
    assert amortization(FULL_YEAR, 2026, 1, cost="500.00", annual="500.00") == Decimal("0.00")
