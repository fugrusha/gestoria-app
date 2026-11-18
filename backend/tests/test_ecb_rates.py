from datetime import date
from decimal import Decimal

import httpx
import pytest
from sqlalchemy import select

from app.core.currencies import ExchangeRateSource
from app.models.exchange_rate import ExchangeRate
from app.services.ecb_rates import (
    EcbRateProvider,
    Observation,
    RateNotFound,
    RateProviderError,
    resolve_rate,
)
from tests.conftest import TestingSessionLocal

# A few published days of a made-up USD series. Weekends and TARGET closing days (1 January, Good Friday and Easter
# Monday) have none; 12 October is a Spanish holiday the ECB works through.
PUBLISHED = {
    date(2025, 12, 31): "1.1750",
    date(2026, 1, 2): "1.1720",
    date(2026, 4, 2): "1.0800",
    date(2026, 4, 7): "1.0810",
    date(2026, 10, 9): "1.0900",
    date(2026, 10, 12): "1.0912",
    date(2026, 11, 12): "1.0830",
    date(2026, 11, 13): "1.08475",
}


class FakeProvider:
    def __init__(self, published=PUBLISHED, error=None):
        self.published = published
        self.error = error
        self.calls = []

    def fetch(self, currency, start, end):
        self.calls.append((currency, start, end))
        if self.error is not None:
            raise self.error
        return [Observation(d, Decimal(r)) for d, r in self.published.items() if start <= d <= end]


@pytest.fixture
def db():
    with TestingSessionLocal() as session:
        yield session


def _cached(db):
    return {row.rate_date: row.rate for row in db.scalars(select(ExchangeRate))}


def test_a_working_day_is_its_own_observation(db):
    resolved = resolve_rate(db, FakeProvider(), "USD", date(2026, 11, 12))

    assert (resolved.requested_date, resolved.rate_date) == (date(2026, 11, 12), date(2026, 11, 12))
    assert resolved.rate == Decimal("1.0830")
    assert resolved.source is ExchangeRateSource.ECB


def test_the_rate_is_an_exact_decimal_with_every_digit(db):
    resolved = resolve_rate(db, FakeProvider(), "USD", date(2026, 11, 13))

    assert isinstance(resolved.rate, Decimal)
    assert str(resolved.rate) == "1.08475"


def test_saturday_resolves_to_friday(db):
    resolved = resolve_rate(db, FakeProvider(), "USD", date(2026, 11, 14))

    assert (resolved.requested_date, resolved.rate_date) == (date(2026, 11, 14), date(2026, 11, 13))
    assert resolved.rate == Decimal("1.08475")


@pytest.mark.parametrize(
    ("asked", "observed"),
    [
        (date(2026, 1, 1), date(2025, 12, 31)),  # New Year
        (date(2026, 4, 3), date(2026, 4, 2)),  # Good Friday
        (date(2026, 4, 6), date(2026, 4, 2)),  # Easter Monday: the last published day is the Thursday
    ],
)
def test_a_target_closing_day_resolves_to_the_last_published_day(db, asked, observed):
    assert resolve_rate(db, FakeProvider(), "USD", asked).rate_date == observed


def test_a_spanish_holiday_the_ecb_works_through_answers_that_day(db):
    resolved = resolve_rate(db, FakeProvider(), "USD", date(2026, 10, 12))

    assert resolved.rate_date == date(2026, 10, 12)
    assert resolved.rate == Decimal("1.0912")


def test_an_empty_window_is_not_found_and_nothing_is_cached(db):
    with pytest.raises(RateNotFound):
        resolve_rate(db, FakeProvider(), "USD", date(2026, 6, 1))

    assert _cached(db) == {}


def test_only_the_ten_days_up_to_the_date_are_asked_for(db):
    provider = FakeProvider()

    resolve_rate(db, provider, "USD", date(2026, 11, 14))

    assert provider.calls == [("USD", date(2026, 11, 4), date(2026, 11, 14))]


def test_every_observation_of_the_window_is_cached_and_a_cached_day_skips_the_provider(db):
    provider = FakeProvider()
    resolve_rate(db, provider, "USD", date(2026, 11, 14))

    assert set(_cached(db)) == {date(2026, 11, 12), date(2026, 11, 13)}
    again = resolve_rate(db, provider, "USD", date(2026, 11, 12))

    assert again.rate == Decimal("1.0830")
    assert len(provider.calls) == 1


def test_a_cached_day_answers_while_the_provider_is_down(db):
    resolve_rate(db, FakeProvider(), "USD", date(2026, 11, 13))

    resolved = resolve_rate(db, FakeProvider(error=RateProviderError("down")), "USD", date(2026, 11, 13))

    assert resolved.rate == Decimal("1.08475")


def test_a_failed_call_stores_nothing(db):
    with pytest.raises(RateProviderError):
        resolve_rate(db, FakeProvider(error=RateProviderError("down")), "USD", date(2026, 11, 13))

    assert _cached(db) == {}


def test_a_cached_rate_is_never_changed_by_a_later_lookup(db):
    resolve_rate(db, FakeProvider(), "USD", date(2026, 11, 13))
    corrected = {**PUBLISHED, date(2026, 11, 13): "1.2000", date(2026, 11, 11): "1.0700"}

    resolve_rate(db, FakeProvider(corrected), "USD", date(2026, 11, 14))

    cached = _cached(db)
    assert cached[date(2026, 11, 13)] == Decimal("1.08475")
    assert cached[date(2026, 11, 11)] == Decimal("1.0700")


def test_a_primary_key_race_is_read_back_instead_of_failing(db):
    # Another request caches the same day between our check and our insert.
    class RacingProvider(FakeProvider):
        def fetch(self, currency, start, end):
            observations = super().fetch(currency, start, end)
            with TestingSessionLocal() as other:
                other.add(ExchangeRate(currency="USD", rate_date=date(2026, 11, 13), rate=Decimal("1.08475")))
                other.commit()
            return observations

    resolved = resolve_rate(db, RacingProvider(), "USD", date(2026, 11, 13))

    assert resolved.rate == Decimal("1.08475")
    assert len(_cached(db)) == 2


# --- the real provider, against a fake transport -----------------------------------------------------------------

CSV = (
    "KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE,OBS_STATUS\n"
    "EXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-12,1.0830,A\n"
    "EXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-11-13,1.08475,A\n"
)


def _provider(handler):
    return EcbRateProvider(transport=httpx.MockTransport(handler))


def test_the_provider_asks_the_ecb_for_the_window_and_reads_decimals():
    seen = []

    def handler(request):
        seen.append(request)
        return httpx.Response(200, text=CSV)

    observations = _provider(handler).fetch("USD", date(2026, 11, 4), date(2026, 11, 14))

    assert observations == [
        Observation(date(2026, 11, 12), Decimal("1.0830")),
        Observation(date(2026, 11, 13), Decimal("1.08475")),
    ]
    assert str(observations[1].rate) == "1.08475"
    url = seen[0].url
    assert url.host == "data-api.ecb.europa.eu"
    assert url.path == "/service/data/EXR/D.USD.EUR.SP00.A"
    assert dict(url.params) == {"format": "csvdata", "startPeriod": "2026-11-04", "endPeriod": "2026-11-14"}


@pytest.mark.parametrize("body", [CSV.splitlines()[0] + "\n", "", "\n"])
def test_a_header_only_or_empty_answer_is_an_empty_window_not_an_error(body):
    # The live ECB answers a window with no observation with 200 and an empty body (checked by hand).
    provider = _provider(lambda request: httpx.Response(200, text=body))

    assert provider.fetch("USD", date(2026, 11, 4), date(2026, 11, 5)) == []


def test_an_empty_answer_through_resolve_is_not_found_rather_than_a_provider_error(db):
    provider = _provider(lambda request: httpx.Response(200, text=""))

    with pytest.raises(RateNotFound):
        resolve_rate(db, provider, "USD", date(2026, 11, 14))


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(500, text="boom"),
        httpx.Response(404, text="No results found"),
        httpx.Response(200, text="<html>maintenance</html>"),
        httpx.Response(200, text="TIME_PERIOD,OBS_VALUE\n2026-11-12,abc\n"),
        httpx.Response(200, text="TIME_PERIOD,OBS_VALUE\nnot-a-date,1.08\n"),
        httpx.Response(200, text="TIME_PERIOD,OBS_VALUE\n2026-11-12,0\n"),
        httpx.Response(200, text="TIME_PERIOD,OBS_VALUE\n2026-11-12,-1.08\n"),
        httpx.Response(200, text="TIME_PERIOD,OBS_VALUE\n2026-11-12,NaN\n"),
    ],
)
def test_an_error_status_or_unreadable_body_is_a_provider_error(response):
    with pytest.raises(RateProviderError):
        _provider(lambda request: response).fetch("USD", date(2026, 11, 4), date(2026, 11, 14))


def test_a_transport_error_is_a_provider_error():
    def handler(request):
        raise httpx.ConnectTimeout("slow", request=request)

    with pytest.raises(RateProviderError):
        _provider(handler).fetch("USD", date(2026, 11, 4), date(2026, 11, 14))


def test_a_malformed_csv_stores_nothing_through_resolve(db):
    provider = _provider(lambda request: httpx.Response(200, text="TIME_PERIOD,OBS_VALUE\n2026-11-12,abc\n"))

    with pytest.raises(RateProviderError):
        resolve_rate(db, provider, "USD", date(2026, 11, 13))

    assert _cached(db) == {}
