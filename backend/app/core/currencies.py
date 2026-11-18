from decimal import Decimal
from enum import StrEnum

from app.core.money import money


class Currency(StrEnum):
    """ISO 4217 codes an income can be in. Adding PLN or GBP is one member here (and one option in the form)."""

    EUR = "EUR"
    USD = "USD"


# The currencies that need an original amount and a rate: everything but the euro.
SUPPORTED_FOREIGN = tuple(c for c in Currency if c is not Currency.EUR)


class ExchangeRateSource(StrEnum):
    """Where an income's rate came from: `ecb` is the one the lookup showed (a label the client sends, not proof),
    `manual` one the user typed."""

    ECB = "ecb"
    MANUAL = "manual"


def convert_to_euros(amount: Decimal, rate: Decimal) -> Decimal:
    """Euros for an amount in a foreign currency. The rate is units of that currency per 1 EUR, as the ECB publishes
    it, so the amount is divided by it and rounded once, half up. Plain Decimal, never a float; the income schema and
    the preview endpoint both call this so they cannot disagree."""
    return money(amount / rate)


def rate_text(rate: Decimal) -> str:
    """A rate as a plain string with at least four decimals and no digit dropped. The column holds eight decimals, so
    1.0840 comes back as 1.08400000; this gives 1.0840 again."""
    whole, _, fraction = f"{rate:f}".partition(".")
    return f"{whole}.{fraction.rstrip('0').ljust(4, '0')}"
