import pytest

from tests.helpers import auth_headers, create_entity
from tests.test_expense_currencies import USD_EXPENSE


@pytest.fixture
def ctx(client):
    headers = auth_headers(client)
    return client, headers, create_entity(client, headers)


def _expense(client, headers, entity, *, usd=True, **extra):
    payload = {**USD_EXPENSE, "expense_date": "2026-02-10", **extra}
    if not usd:
        payload = {
            key: value for key, value in payload.items()
            if key not in ("currency", "original_amount", "exchange_rate", "exchange_rate_date", "exchange_rate_source")
        } | {"base_amount": "922.51"}
    response = client.post(f"/api/v1/entities/{entity}/expenses", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def _report(client, headers, entity, model, quarter=1):
    response = client.get(
        f"/api/v1/entities/{entity}/reports/modelo-{model}",
        params={"year": 2026, "quarter": quarter},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_usd_and_equivalent_eur_mixed_ledgers_have_identical_130_303_390(ctx):
    client, headers, entity = ctx
    equivalent = create_entity(client, headers, name="Equivalent EUR", nif="87654321X")
    for target, usd in ((entity, True), (equivalent, False)):
        _expense(client, headers, target, usd=usd, deductible_percentage="50.00")
        _expense(client, headers, target, usd=usd, operation_type="reverse_charge", provider_country="IE", provider_tax_id="IE9740425P")
        _expense(client, headers, target, usd=usd, operation_type="reverse_charge", provider_country="US")
        _expense(
            client, headers, target, usd=usd,
            asset={"annual_amortization_amount": "300.00", "acquisition_date": "2026-01-01"},
        )
        response = client.post(
            f"/api/v1/entities/{target}/expenses",
            json={"category": "6297", "provider_name": "EUR service", "expense_date": "2026-02-10", "base_amount": "9.09"},
            headers=headers,
        )
        assert response.status_code == 201
    for model in (130, 303, 390):
        assert _report(client, headers, entity, model) == _report(client, headers, equivalent, model)
    report130 = _report(client, headers, entity, 130)
    assert report130["gastos_deducibles"] == "2390.37"
    assert report130["amortizaciones"] == "75.00"
    report303 = _report(client, headers, entity, 303)
    assert report303["total_soportado_base"] == "1854.11"
    assert report303["total_soportado_deducible"] == "292.51"
    assert report303["inversion_sujeto_pasivo_gastos"] == "1845.02"
    # Existing gap deliberately unchanged: no self-assessed reverse-charge IVA.
    assert report303["total_devengado"] == "0.00"
    assert report303["resultado"] == "-292.51"


def test_mixed_usd_and_eur_current_expenses_sum_in_euros(ctx):
    client, headers, entity = ctx
    _expense(client, headers, entity, original_amount="100.00", exchange_rate="1.1")
    response = client.post(
        f"/api/v1/entities/{entity}/expenses",
        headers=headers,
        json={"category": "6297", "provider_name": "EUR service", "expense_date": "2026-02-10", "base_amount": "9.09"},
    )
    assert response.status_code == 201
    assert _report(client, headers, entity, 130)["gastos_deducibles"] == "100.00"


def test_349_uses_converted_eu_service_base_and_excludes_us_independently_of_currency(ctx):
    client, headers, entity = ctx
    _expense(client, headers, entity, operation_type="reverse_charge", provider_country="IE", provider_tax_id="IE9740425P")
    _expense(client, headers, entity, operation_type="reverse_charge", provider_country="US", provider_tax_id="US-123")
    _expense(client, headers, entity, operation_type="taxable", provider_country="IE", provider_tax_id="IE1234567A")
    report = _report(client, headers, entity, 349)
    assert report["revisar"] == []
    assert len(report["operadores"]) == 1
    operator = report["operadores"][0]
    assert (operator["clave"], operator["country"], operator["vat_number"], operator["base"]) == (
        "I", "IE", "IE9740425P", "922.51"
    )
    assert report["totales"] == [
        {"clave": "S", "base": "0.00", "operadores": 0},
        {"clave": "I", "base": "922.51", "operadores": 1},
    ]
