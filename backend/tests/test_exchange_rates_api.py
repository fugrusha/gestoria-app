from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.api.deps import get_rate_provider
from app.main import app
from app.models.exchange_rate import ExchangeRate
from app.services.ecb_rates import Observation, RateProviderError
from tests.conftest import TestingSessionLocal
from tests.helpers import auth_headers
from tests.test_ecb_rates import PUBLISHED

RATES = "/api/v1/exchange-rates"


class FakeProvider:
    def __init__(self, error=None):
        self.error = error
        self.calls = 0

    def fetch(self, currency, start, end):
        self.calls += 1
        if self.error is not None:
            raise self.error
        return [Observation(d, Decimal(r)) for d, r in PUBLISHED.items() if start <= d <= end]


@pytest.fixture
def provider(client):
    fake = FakeProvider()
    app.dependency_overrides[get_rate_provider] = lambda: fake
    return fake


@pytest.fixture
def headers(client):
    return auth_headers(client)


def _lookup(client, headers, currency="USD", day="2026-11-12"):
    return client.get(RATES, params={"currency": currency, "date": day}, headers=headers)


# --- lookup ---------------------------------------------------------------------------------------------------


def test_lookup_of_a_working_day(client, headers, provider):
    response = _lookup(client, headers)

    assert response.status_code == 200
    assert response.json() == {
        "currency": "USD",
        "requested_date": "2026-11-12",
        "rate_date": "2026-11-12",
        "rate": "1.0830",
        "source": "ecb",
    }


def test_the_rate_is_an_exact_string_and_keeps_five_decimals(client, headers, provider):
    assert _lookup(client, headers, day="2026-11-13").json()["rate"] == "1.08475"


def test_a_saturday_answers_fridays_rate_and_reports_both_dates(client, headers, provider):
    body = _lookup(client, headers, day="2026-11-14").json()

    assert (body["requested_date"], body["rate_date"], body["rate"]) == ("2026-11-14", "2026-11-13", "1.08475")


def test_both_endpoints_need_a_token(client, provider):
    assert client.get(RATES, params={"currency": "USD", "date": "2026-11-12"}).status_code == 401
    assert client.get(f"{RATES}/convert", params={"amount": "1000.00", "rate": "1.0840"}).status_code == 401
    assert provider.calls == 0


def test_usd_is_supported(client, headers, provider):
    assert _lookup(client, headers, "USD").status_code == 200


@pytest.mark.parametrize("currency", ["EUR", "XYZ", "usd", "US", "USDX", ""])
def test_other_currencies_are_422_without_calling_the_provider(client, headers, provider, currency):
    assert _lookup(client, headers, currency).status_code == 422
    assert provider.calls == 0


@pytest.mark.parametrize("day", ["tomorrow", "2026-13-01", "12/11/2026", ""])
def test_a_malformed_date_is_422_without_calling_the_provider(client, headers, provider, day):
    assert _lookup(client, headers, day=day).status_code == 422
    assert client.get(RATES, params={"currency": "USD"}, headers=headers).status_code == 422
    assert provider.calls == 0


def test_a_second_request_is_served_from_the_cache(client, headers, provider):
    first = _lookup(client, headers).json()
    second = _lookup(client, headers).json()

    assert first == second
    assert provider.calls == 1


def test_a_cached_rate_is_shared_between_users(client, headers, provider):
    _lookup(client, headers)
    other = auth_headers(client, email="other@example.com")

    response = _lookup(client, other)

    assert response.json()["rate"] == "1.0830"
    assert provider.calls == 1


def test_a_cached_day_answers_while_the_ecb_is_down(client, headers, provider):
    _lookup(client, headers)
    provider.error = RateProviderError("down")

    assert _lookup(client, headers).status_code == 200


def test_no_rate_in_reach_is_404(client, headers, provider):
    response = _lookup(client, headers, day="2026-06-01")

    assert response.status_code == 404


def test_an_unreachable_ecb_is_502_and_caches_nothing(client, headers, provider):
    provider.error = RateProviderError("down")

    response = _lookup(client, headers)

    assert response.status_code == 502
    assert "could not be fetched" in response.json()["detail"]
    with TestingSessionLocal() as db:
        assert db.scalars(select(ExchangeRate)).all() == []


# --- conversion -----------------------------------------------------------------------------------------------


def _convert(client, headers, amount, rate):
    return client.get(f"{RATES}/convert", params={"amount": amount, "rate": rate}, headers=headers)


def test_conversion(client, headers, provider):
    response = _convert(client, headers, "1000.00", "1.0840")

    assert response.status_code == 200
    assert response.json() == {"base_amount": "922.51"}
    assert provider.calls == 0


def test_conversion_rounds_half_up(client, headers, provider):
    assert _convert(client, headers, "0.01", "2").json() == {"base_amount": "0.01"}


def test_conversion_gives_the_figure_an_income_with_the_same_amount_and_rate_gets(client, headers, provider):
    from tests.helpers import create_entity

    entity_id = create_entity(client, headers)
    income = {
        "invoice_number": "FX-1",
        "issue_date": "2026-11-12",
        "client_name": "Globex",
        "currency": "USD",
        "original_amount": "1234.56",
        "exchange_rate": "1.08475",
        "exchange_rate_date": "2026-11-12",
        "exchange_rate_source": "manual",
    }
    saved = client.post(f"/api/v1/entities/{entity_id}/incomes", json=income, headers=headers).json()

    preview = _convert(client, headers, "1234.56", "1.08475").json()

    assert preview["base_amount"] == saved["base_amount"]


@pytest.mark.parametrize("rate", ["0", "-1.08", "abc", "", "NaN", "1.084000001"])
def test_an_invalid_rate_is_422(client, headers, provider, rate):
    assert _convert(client, headers, "1000.00", rate).status_code == 422


@pytest.mark.parametrize("amount", ["abc", "", "1000.005", "NaN"])
def test_an_invalid_amount_is_422(client, headers, provider, amount):
    assert _convert(client, headers, amount, "1.0840").status_code == 422


def test_a_rate_of_eight_decimals_is_accepted(client, headers, provider):
    assert _convert(client, headers, "1000.00", "1.08400001").status_code == 200
