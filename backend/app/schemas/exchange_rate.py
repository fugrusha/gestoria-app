from datetime import date
from decimal import Decimal

from pydantic import BaseModel

from app.core.currencies import ExchangeRateSource
from app.schemas.types import ExchangeRate


class RateLookup(BaseModel):
    currency: str
    # The day the user asked for, and the day the ECB's rate is from: they differ on a weekend or a TARGET holiday.
    requested_date: date
    rate_date: date
    # Units of the currency per 1 EUR, an exact decimal string.
    rate: ExchangeRate
    source: ExchangeRateSource


class EuroConversion(BaseModel):
    base_amount: Decimal
