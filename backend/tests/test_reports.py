import itertools
from decimal import Decimal

import pytest

from tests.helpers import auth_headers, create_entity

# The invoice number is unique within an entity, so each helper call needs its own.
_numbers = itertools.count(1)


def _income(client, headers, entity_id, base="1000.00", on="2026-02-01", **extra):
    payload = {"invoice_number": f"N{next(_numbers)}", "issue_date": on, "client_name": "Acme", "base_amount": base, **extra}
    response = client.post(f"/api/v1/entities/{entity_id}/incomes", json=payload, headers=headers)
    assert response.status_code == 201, response.text


def _expense(client, headers, entity_id, base="100.00", on="2026-02-10", **extra):
    payload = {
        "category": "6297",
        "provider_name": "Cloud Inc",
        "expense_date": on,
        "base_amount": base,
        **extra,
    }
    response = client.post(f"/api/v1/entities/{entity_id}/expenses", json=payload, headers=headers)
    assert response.status_code == 201, response.text


def _modelo_303(client, headers, entity_id, year=2026, quarter=1):
    response = client.get(
        f"/api/v1/entities/{entity_id}/reports/modelo-303", params={"year": year, "quarter": quarter}, headers=headers
    )
    assert response.status_code == 200, response.text
    return response.json()


def _modelo_390(client, headers, entity_id, year=2026):
    response = client.get(f"/api/v1/entities/{entity_id}/reports/modelo-390", params={"year": year}, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def _lines(lines):
    return [(Decimal(line["rate"]), line["base"], line["cuota"]) for line in lines]


@pytest.fixture
def setup(client):
    headers = auth_headers(client)
    return client, headers, create_entity(client, headers)


def test_303_applies_deductible_percentage_to_iva_soportado(setup):
    client, headers, entity_id = setup
    _expense(client, headers, entity_id, base="100.00", iva_rate="21.00", deductible_percentage="50.00")

    report = _modelo_303(client, headers, entity_id)

    assert _lines(report["soportado"]) == [(Decimal("21"), "100.00", "10.50")]
    assert report["total_soportado_deducible"] == "10.50"
    assert report["resultado"] == "-10.50"


def test_303_fully_deductible_default_counts_full_iva(setup):
    client, headers, entity_id = setup
    _expense(client, headers, entity_id, base="100.00")

    assert _modelo_303(client, headers, entity_id)["total_soportado_deducible"] == "21.00"


def test_303_mixed_rates_and_result(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00", iva_rate="21.00")
    _income(client, headers, entity_id, base="500.00", iva_rate="10.00")
    _expense(client, headers, entity_id, base="1000.00", iva_rate="10.00")

    report = _modelo_303(client, headers, entity_id)

    assert _lines(report["devengado"]) == [
        (Decimal("10"), "500.00", "50.00"),
        (Decimal("21"), "1000.00", "210.00"),
    ]
    assert report["total_devengado"] == "260.00"
    assert report["total_soportado_deducible"] == "100.00"
    assert report["resultado"] == "160.00"


def test_303_negative_result_is_reported_as_negative(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="100.00")
    _expense(client, headers, entity_id, base="1000.00")

    report = _modelo_303(client, headers, entity_id)

    assert report["total_devengado"] == "21.00"
    assert report["total_soportado_deducible"] == "210.00"
    assert report["resultado"] == "-189.00"


def test_303_reports_non_taxable_operations_separately(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="800.00", operation_type="exempt")
    _income(client, headers, entity_id, base="200.00", operation_type="non_subject")
    _income(client, headers, entity_id, base="300.00", operation_type="reverse_charge")
    _expense(client, headers, entity_id, base="400.00", operation_type="reverse_charge")

    report = _modelo_303(client, headers, entity_id)

    assert report["operaciones_exentas"] == "800.00"
    assert report["operaciones_no_sujetas"] == "200.00"
    assert report["inversion_sujeto_pasivo_ingresos"] == "300.00"
    assert report["inversion_sujeto_pasivo_gastos"] == "400.00"
    assert report["devengado"] == []
    assert report["soportado"] == []
    assert report["resultado"] == "0.00"


def test_303_zero_rate_taxable_is_not_counted_as_exempt(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="300.00", iva_rate="0.00")

    report = _modelo_303(client, headers, entity_id)

    assert _lines(report["devengado"]) == [(Decimal("0"), "300.00", "0.00")]
    assert report["operaciones_exentas"] == "0.00"


def test_303_other_rates_get_their_own_line(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="100.00", iva_rate="4.00")
    _income(client, headers, entity_id, base="100.00", iva_rate="7.00")

    report = _modelo_303(client, headers, entity_id)

    assert [line[0] for line in _lines(report["devengado"])] == [Decimal("4"), Decimal("7")]


def test_303_total_soportado_base_sums_across_rates(setup):
    client, headers, entity_id = setup
    _expense(client, headers, entity_id, base="400.00", iva_rate="21.00")
    _expense(client, headers, entity_id, base="200.00", iva_rate="10.00")

    assert _modelo_303(client, headers, entity_id)["total_soportado_base"] == "600.00"


def test_303_total_soportado_base_counts_the_full_base_of_a_partially_deductible_expense(setup):
    client, headers, entity_id = setup
    _expense(client, headers, entity_id, base="100.00", iva_rate="21.00", deductible_percentage="50.00")

    report = _modelo_303(client, headers, entity_id)

    assert report["total_soportado_base"] == "100.00"
    assert report["total_soportado_deducible"] == "10.50"


def test_303_total_soportado_base_excludes_non_taxable_expenses(setup):
    client, headers, entity_id = setup
    _expense(client, headers, entity_id, base="100.00")
    _expense(client, headers, entity_id, base="300.00", operation_type="reverse_charge")
    _expense(client, headers, entity_id, base="50.00", operation_type="exempt")
    _expense(client, headers, entity_id, base="70.00", operation_type="non_subject")

    assert _modelo_303(client, headers, entity_id)["total_soportado_base"] == "100.00"


def test_303_total_soportado_base_is_zero_without_expenses(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id)

    assert _modelo_303(client, headers, entity_id)["total_soportado_base"] == "0.00"


def test_303_quarter_boundaries(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="100.00", on="2026-03-31")
    _income(client, headers, entity_id, base="200.00", on="2026-04-01")

    q1 = _modelo_303(client, headers, entity_id, quarter=1)
    q2 = _modelo_303(client, headers, entity_id, quarter=2)

    assert q1["total_devengado"] == "21.00"
    assert q2["total_devengado"] == "42.00"


def test_303_excludes_other_entities(setup):
    client, headers, entity_id = setup
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    _income(client, headers, other_entity_id, base="9999.00")

    assert _modelo_303(client, headers, entity_id)["total_devengado"] == "0.00"


@pytest.mark.parametrize("quarter", [0, 5])
def test_303_invalid_quarter_is_422(setup, quarter):
    client, headers, entity_id = setup

    response = client.get(
        f"/api/v1/entities/{entity_id}/reports/modelo-303", params={"year": 2026, "quarter": quarter}, headers=headers
    )

    assert response.status_code == 422


def test_390_sums_four_quarters(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00", on="2026-02-01", iva_rate="10.00")
    _income(client, headers, entity_id, base="500.00", on="2026-05-01", iva_rate="10.00")
    _expense(client, headers, entity_id, base="200.00", on="2026-08-01", iva_rate="10.00")
    _income(client, headers, entity_id, base="700.00", on="2026-11-01", iva_rate="10.00")

    report = _modelo_390(client, headers, entity_id)

    assert [t["resultado"] for t in report["trimestres"]] == ["100.00", "50.00", "-20.00", "70.00"]
    assert report["resultado"] == "200.00"
    assert report["total_devengado"] == "220.00"
    assert report["total_soportado_deducible"] == "20.00"
    assert _lines(report["devengado"]) == [(Decimal("10"), "2200.00", "220.00")]
    assert _lines(report["soportado"]) == [(Decimal("10"), "200.00", "20.00")]


def test_390_total_soportado_base_sums_four_quarters(setup):
    client, headers, entity_id = setup
    _expense(client, headers, entity_id, base="100.00", on="2026-02-01")
    _expense(client, headers, entity_id, base="250.00", on="2026-08-01")
    _expense(client, headers, entity_id, base="50.00", on="2026-11-01")

    report = _modelo_390(client, headers, entity_id)

    assert [t["total_soportado_base"] for t in report["trimestres"]] == ["100.00", "0.00", "250.00", "50.00"]
    assert report["total_soportado_base"] == "400.00"


def test_390_empty_year_still_succeeds(setup):
    client, headers, entity_id = setup

    report = _modelo_390(client, headers, entity_id)

    assert len(report["trimestres"]) == 4
    assert report["resultado"] == "0.00"
    assert report["devengado"] == []


def test_390_single_active_quarter(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00", on="2026-05-01")

    report = _modelo_390(client, headers, entity_id)

    assert [t["total_devengado"] for t in report["trimestres"]] == ["0.00", "210.00", "0.00", "0.00"]
    assert report["resultado"] == "210.00"


def test_390_requires_year(setup):
    client, headers, entity_id = setup

    assert client.get(f"/api/v1/entities/{entity_id}/reports/modelo-390", headers=headers).status_code == 422


def test_390_only_counts_requested_year(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00", on="2025-12-31")
    _income(client, headers, entity_id, base="1000.00", on="2027-01-01")

    assert _modelo_390(client, headers, entity_id)["total_devengado"] == "0.00"


def test_303_and_390_ignore_assets(client):
    headers = auth_headers(client)
    with_asset = create_entity(client, headers)
    without_asset = create_entity(client, headers, name="Otra", nif="87654321X")
    for entity_id in (with_asset, without_asset):
        _income(client, headers, entity_id)
        _expense(client, headers, entity_id)
    asset = {
        "description": "MacBook Pro",
        "acquisition_date": "2025-08-15",
        "acquisition_cost": "1200.00",
        "annual_amortization_amount": "300.00",
    }
    assert client.post(f"/api/v1/entities/{with_asset}/assets", json=asset, headers=headers).status_code == 201

    for quarter in (1, 2, 3, 4):
        assert _modelo_303(client, headers, with_asset, quarter=quarter) == _modelo_303(
            client, headers, without_asset, quarter=quarter
        )
    assert _modelo_390(client, headers, with_asset) == _modelo_390(client, headers, without_asset)


# --- A gasto that has an asset counts in the IVA reports like any other gasto ---


def _laptop(client, headers, entity_id, on="2026-02-10"):
    payload = {
        "category": "6293",
        "provider_name": "PCComponentes",
        "expense_date": on,
        "base_amount": "1500.00",
        "asset": {"annual_amortization_amount": "300.00"},
    }
    response = client.post(f"/api/v1/entities/{entity_id}/expenses", json=payload, headers=headers)
    assert response.status_code == 201, response.text


def test_303_counts_a_gasto_with_an_asset_in_its_invoice_quarter(setup):
    client, headers, entity_id = setup
    _laptop(client, headers, entity_id)

    report = _modelo_303(client, headers, entity_id, quarter=1)

    assert _lines(report["soportado"]) == [(Decimal("21"), "1500.00", "315.00")]
    assert report["total_soportado_base"] == "1500.00"
    assert report["total_soportado_deducible"] == "315.00"


def test_303_does_not_repeat_it_in_later_quarters_while_the_asset_amortizes(setup):
    client, headers, entity_id = setup
    _laptop(client, headers, entity_id)

    for quarter in (2, 3, 4):
        report = _modelo_303(client, headers, entity_id, quarter=quarter)
        assert report["soportado"] == []
        assert report["total_soportado_deducible"] == "0.00"


def test_390_counts_it_once(setup):
    client, headers, entity_id = setup
    _laptop(client, headers, entity_id)

    report = _modelo_390(client, headers, entity_id)

    assert _lines(report["soportado"]) == [(Decimal("21"), "1500.00", "315.00")]
    assert report["total_soportado_base"] == "1500.00"
    assert report["total_soportado_deducible"] == "315.00"


def test_deleting_the_asset_leaves_303_and_390_unchanged(setup):
    client, headers, entity_id = setup
    _laptop(client, headers, entity_id)
    before = (_modelo_303(client, headers, entity_id, quarter=1), _modelo_390(client, headers, entity_id))
    asset_id = client.get(f"/api/v1/entities/{entity_id}/assets", headers=headers).json()[0]["id"]

    client.delete(f"/api/v1/entities/{entity_id}/assets/{asset_id}", headers=headers)

    assert (_modelo_303(client, headers, entity_id, quarter=1), _modelo_390(client, headers, entity_id)) == before


def test_a_foreign_currency_income_reaches_130_and_303_by_its_euro_base(setup):
    client, headers, entity_id = setup
    usd = {
        "invoice_number": f"N{next(_numbers)}",
        "issue_date": "2026-02-01",
        "client_name": "Globex Inc",
        "currency": "USD",
        "original_amount": "1000.00",
        "exchange_rate": "1.0840",
        "exchange_rate_date": "2026-01-30",
        "exchange_rate_source": "ecb",
    }
    created = client.post(f"/api/v1/entities/{entity_id}/incomes", json=usd, headers=headers)
    assert created.status_code == 201 and created.json()["base_amount"] == "922.51"
    _income(client, headers, entity_id, base="77.49")

    modelo_130 = client.get(
        f"/api/v1/entities/{entity_id}/reports/modelo-130", params={"year": 2026, "quarter": 1}, headers=headers
    ).json()
    modelo_303 = _modelo_303(client, headers, entity_id)

    assert modelo_130["ingresos_computables"] == "1000.00"
    assert _lines(modelo_303["devengado"]) == [(Decimal("21"), "1000.00", "210.00")]
    # The 390 rolls the same quarters up, so it reads the same euro figure.
    assert _lines(_modelo_390(client, headers, entity_id)["devengado"]) == [(Decimal("21"), "1000.00", "210.00")]
