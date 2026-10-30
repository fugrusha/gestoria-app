from enum import StrEnum


class AmortizationMethod(StrEnum):
    """How an asset's annual amortization is spread over the year it was acquired.
    Every later year counts a quarter of the annual amount per quarter elapsed."""

    MONTHLY = "monthly"
    QUARTERLY = "quarterly"
    FULL_YEAR = "full_year"
