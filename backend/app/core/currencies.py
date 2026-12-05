from datetime import date
from decimal import Decimal
from enum import StrEnum
from typing import Any, Protocol

from app.core.money import money


class Currency(StrEnum):
    """ISO 4217 codes supported by the ledgers."""

    EUR = "EUR"
    USD = "USD"


# The currencies that need an original amount and a rate: everything but the euro.
SUPPORTED_FOREIGN = tuple(c for c in Currency if c is not Currency.EUR)


class ExchangeRateSource(StrEnum):
    """Where a ledger entry's rate came from: `ecb` is the one the lookup showed (a label the client sends, not proof),
    `manual` one the user typed."""

    ECB = "ecb"
    MANUAL = "manual"


FOREIGN_FIELDS = ("original_amount", "exchange_rate", "exchange_rate_date", "exchange_rate_source")
BASE_INPUTS = frozenset({"currency", "original_amount", "exchange_rate"})


class CurrencySnapshot(Protocol):
    currency: str
    base_amount: Decimal
    original_amount: Decimal | None
    exchange_rate: Decimal | None
    exchange_rate_date: date | None
    exchange_rate_source: ExchangeRateSource | None


def validate_currency_snapshot(
    currency: str, base_amount: Decimal | None, foreign: tuple[object, ...], *, resource: str
) -> None:
    """Check a complete snapshot after typed field validation, for both create and merged PATCH values."""
    if currency == Currency.EUR:
        if base_amount is None:
            raise ValueError(f"base_amount is required for an {resource} in EUR")
        if any(value is not None for value in foreign):
            raise ValueError(f"an {resource} in EUR has no original amount, exchange rate, rate date or rate source")
        return
    if any(value is None for value in foreign):
        raise ValueError(
            f"an {resource} in {currency} needs original_amount, exchange_rate, exchange_rate_date "
            "and exchange_rate_source"
        )
    if base_amount is not None:
        raise ValueError(f"base_amount is derived for an {resource} in {currency}, do not send it")


def apply_currency_patch(snapshot: CurrencySnapshot, changes: dict[str, Any], *, resource: str) -> None:
    """Validate merged values and add derived changes without mutating the saved row."""
    if not (BASE_INPUTS | {"base_amount", *FOREIGN_FIELDS}) & changes.keys():
        return
    if "currency" in changes:
        changes["currency"] = Currency(changes["currency"]).value
    currency = changes.get("currency", snapshot.currency)
    if currency == Currency.EUR:
        # Returning to EUR clears the snapshot; supplied non-null foreign values still conflict.
        foreign = tuple(changes.get(field) for field in FOREIGN_FIELDS)
        validate_currency_snapshot(
            currency, changes.get("base_amount", snapshot.base_amount), foreign, resource=resource
        )
        changes.update(dict.fromkeys(FOREIGN_FIELDS))
        return

    merged = {field: changes.get(field, getattr(snapshot, field)) for field in FOREIGN_FIELDS}
    validate_currency_snapshot(
        currency, changes.get("base_amount"), tuple(merged.values()), resource=resource
    )
    if BASE_INPUTS & changes.keys():
        changes["base_amount"] = convert_to_euros(merged["original_amount"], merged["exchange_rate"])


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
