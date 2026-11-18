from datetime import date
from decimal import Decimal

from sqlalchemy import Enum, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.categories import stored_values
from app.core.currencies import ExchangeRateSource
from app.database import Base


class ExchangeRate(Base):
    """One published reference rate, kept so a lookup for a known day never calls the ECB again. Public data shared by
    every user, so no entity column. Rows are inserted and never updated: a rate the ECB corrects later does not move
    one already read (the rate stored on an income is what counts for that income)."""

    __tablename__ = "exchange_rates"

    currency: Mapped[str] = mapped_column(String(3), primary_key=True)
    # The day the ECB published the rate (the observation), not the day a lookup asked for.
    rate_date: Mapped[date] = mapped_column(primary_key=True)
    # Units of the currency per 1 EUR.
    rate: Mapped[Decimal] = mapped_column(Numeric(18, 8))
    source: Mapped[ExchangeRateSource] = mapped_column(
        Enum(ExchangeRateSource, native_enum=False, length=10, values_callable=stored_values),
        default=ExchangeRateSource.ECB,
    )
