from datetime import date
from decimal import Decimal
from fractions import Fraction

from app.core.amortization import AmortizationMethod
from app.core.money import money

QUARTERS_PER_YEAR = 4


def _quarter_of(month: int) -> int:
    return (month - 1) // 3 + 1


def _acquisition_year_fraction(method: AmortizationMethod, acquired: date, quarter: int) -> Fraction:
    """The share of the annual amount counted through the end of `quarter` of the year of acquisition."""
    acquisition_quarter = _quarter_of(acquired.month)
    if quarter < acquisition_quarter:
        return Fraction(0)
    match method:
        case AmortizationMethod.MONTHLY:
            return Fraction(3 * quarter - acquired.month + 1, 12)
        case AmortizationMethod.QUARTERLY:
            return Fraction(quarter - acquisition_quarter + 1, QUARTERS_PER_YEAR)
        case AmortizationMethod.FULL_YEAR:
            return Fraction(1)


def year_to_date_amortization(
    *,
    acquired: date,
    cost: Decimal,
    annual_amount: Decimal,
    method: AmortizationMethod,
    year: int,
    quarter: int,
) -> Decimal:
    """Amortization counted for an asset from 1 January through the end of `quarter` of `year`.

    The acquisition year follows the asset's method; every later year counts a quarter of the
    annual amount per quarter elapsed. The total over all years never exceeds the cost, so the
    current year is limited by what the earlier years left of it. Exact fractions are used
    throughout and the result is rounded to the cent once.
    """
    if year < acquired.year:
        return money(Decimal("0"))

    if year == acquired.year:
        this_year = _acquisition_year_fraction(method, acquired, quarter)
        earlier_years = Fraction(0)
    else:
        this_year = Fraction(quarter, QUARTERS_PER_YEAR)
        # The acquisition year as it stood at its end, plus every whole year in between.
        earlier_years = _acquisition_year_fraction(method, acquired, QUARTERS_PER_YEAR) + (year - acquired.year - 1)

    annual = Fraction(annual_amount)
    remaining_cost = max(Fraction(cost) - annual * earlier_years, Fraction(0))
    counted = min(annual * this_year, remaining_cost)
    return money(Decimal(counted.numerator) / Decimal(counted.denominator))
