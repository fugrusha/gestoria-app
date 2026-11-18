from datetime import date
from decimal import Decimal

from app.core.currencies import rate_text
from app.core.money import money


def format_amount(value: Decimal | str) -> str:
    """The Spanish way, as the invoice template prints it: a dot for thousands, a comma for the two decimals
    (1.234,50). Taken from the decimal the ledger holds, never through a float, so cents stay exact."""
    grouped = f"{money(Decimal(value)):,f}"
    return grouped.translate({ord(","): ".", ord("."): ","})


def format_iban(value: str) -> str:
    """An IBAN in groups of four characters, the way it is read aloud and printed on paper."""
    return " ".join(value[i : i + 4] for i in range(0, len(value), 4))


def format_date(value: date) -> str:
    """DD.MM.YYYY, the template's date format."""
    return f"{value.day:02d}.{value.month:02d}.{value.year:04d}"


def format_rate(value: Decimal | str) -> str:
    """An exchange rate with a comma, at least four decimals and no digit dropped (1,0840, 1,08475)."""
    return rate_text(Decimal(value)).replace(".", ",")
