import csv
import io
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation
from typing import Protocol

import httpx
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.currencies import ExchangeRateSource
from app.models.exchange_rate import ExchangeRate

ECB_URL = "https://data-api.ecb.europa.eu/service/data/EXR/D.{currency}.EUR.SP00.A"
TIMEOUT_SECONDS = 5.0
# How far back a lookup reaches for a day without a rate. Ten days spans any run of weekends and TARGET closures
# (Easter and Christmas runs are at most five).
WINDOW_DAYS = 10


class RateProviderError(Exception):
    """The provider could not give a usable answer: unreachable, an error status or a body that is not the CSV."""


class RateNotFound(Exception):
    """The provider answered, but no rate was published within reach of the requested date."""


@dataclass(frozen=True)
class Observation:
    rate_date: date
    rate: Decimal


@dataclass(frozen=True)
class ResolvedRate:
    currency: str
    requested_date: date
    rate_date: date
    rate: Decimal
    source: ExchangeRateSource


class RateProvider(Protocol):
    def fetch(self, currency: str, start: date, end: date) -> list[Observation]:
        """The observations published from `start` to `end` inclusive, in any order; raises RateProviderError."""
        ...


class EcbRateProvider:
    """The ECB's data API: daily euro reference rates, units of the currency per 1 EUR. No key. A transport can be
    passed in for tests; nothing in the suite touches the network."""

    def __init__(self, transport: httpx.BaseTransport | None = None) -> None:
        self._transport = transport

    def fetch(self, currency: str, start: date, end: date) -> list[Observation]:
        params = {"format": "csvdata", "startPeriod": start.isoformat(), "endPeriod": end.isoformat()}
        try:
            with httpx.Client(timeout=TIMEOUT_SECONDS, transport=self._transport) as client:
                response = client.get(ECB_URL.format(currency=currency), params=params)
        except httpx.HTTPError as error:
            raise RateProviderError(f"ECB request failed: {error.__class__.__name__}") from error
        if response.status_code != 200:
            raise RateProviderError(f"ECB answered {response.status_code}")
        return _parse(response.text)


def _parse(body: str) -> list[Observation]:
    """TIME_PERIOD and OBS_VALUE from the CSV, the value read straight into a Decimal (never a float)."""
    if not body.strip():
        # The live API answers a window with no observation (a weekend, a date in the future) with 200 and nothing.
        return []
    reader = csv.DictReader(io.StringIO(body))
    if reader.fieldnames is None or not {"TIME_PERIOD", "OBS_VALUE"} <= set(reader.fieldnames):
        raise RateProviderError("ECB answer has no TIME_PERIOD and OBS_VALUE columns")
    observations = []
    for row in reader:
        try:
            rate = Decimal(row["OBS_VALUE"])
            when = date.fromisoformat(row["TIME_PERIOD"])
        except (InvalidOperation, ValueError, TypeError) as error:
            raise RateProviderError("ECB answer has an unreadable row") from error
        if not rate.is_finite() or rate <= 0:
            raise RateProviderError("ECB answer has a rate that is not above zero")
        observations.append(Observation(when, rate))
    return observations


def _store(db: Session, currency: str, observations: list[Observation]) -> None:
    """Insert the observations not yet cached and never touch one that is: a rate the ECB corrects later does not
    move one already read. Two requests can race on the same day; the primary key refuses the second insert, and the
    second pass then finds the row there."""
    for _ in range(2):
        for observation in observations:
            if db.get(ExchangeRate, (currency, observation.rate_date)) is None:
                db.add(
                    ExchangeRate(
                        currency=currency,
                        rate_date=observation.rate_date,
                        rate=observation.rate,
                        source=ExchangeRateSource.ECB,
                    )
                )
        try:
            db.commit()
            return
        except IntegrityError:
            db.rollback()
    raise RateProviderError("could not store the fetched rates")


def resolve_rate(db: Session, provider: RateProvider, currency: str, requested: date) -> ResolvedRate:
    """The rate of `requested`, or of the latest earlier day that has one. A cached day is answered without the
    provider; otherwise one window is fetched, every observation in it is cached, and nothing is stored on failure."""
    cached = db.get(ExchangeRate, (currency, requested))
    if cached is not None:
        return ResolvedRate(currency, requested, cached.rate_date, cached.rate, cached.source)

    observations = provider.fetch(currency, requested - timedelta(days=WINDOW_DAYS), requested)
    reachable = [o for o in observations if o.rate_date <= requested]
    if not reachable:
        raise RateNotFound(f"no {currency} rate published up to {requested.isoformat()}")
    _store(db, currency, reachable)
    latest = max(reachable, key=lambda o: o.rate_date)
    return ResolvedRate(currency, requested, latest.rate_date, latest.rate, ExchangeRateSource.ECB)
