import pytest

from tests.helpers import auth_headers, create_entity


def _income(client, headers, entity_id, base="1000.00", on="2026-02-01", **extra):
    payload = {"invoice_number": "N", "issue_date": on, "client_name": "Acme", "base_amount": base, **extra}
    assert client.post(f"/api/v1/entities/{entity_id}/incomes", json=payload, headers=headers).status_code == 201


def _expense(client, headers, entity_id, base="100.00", on="2026-02-10", **extra):
    payload = {
        "category": "software_y_suscripciones",
        "provider_name": "Cloud Inc",
        "expense_date": on,
        "base_amount": base,
        **extra,
    }
    assert client.post(f"/api/v1/entities/{entity_id}/expenses", json=payload, headers=headers).status_code == 201


def _modelo_130(client, headers, entity_id, quarter, year=2026):
    response = client.get(
        f"/api/v1/entities/{entity_id}/reports/modelo-130", params={"year": year, "quarter": quarter}, headers=headers
    )
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture
def setup(client):
    headers = auth_headers(client)
    return client, headers, create_entity(client, headers)


def test_first_quarter_equals_its_own_totals(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id)
    _expense(client, headers, entity_id)

    report = _modelo_130(client, headers, entity_id, quarter=1)

    assert report["ingresos_computables"] == "1000.00"
    assert report["gastos_deducibles"] == "100.00"
    assert report["pago_fraccionado"] == "171.00"
    assert report["retenciones_soportadas"] == "150.00"
    assert report["a_ingresar"] == "21.00"


def test_second_quarter_is_cumulative_and_nets_the_first(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, on="2026-02-01")
    _expense(client, headers, entity_id, on="2026-02-10")
    _income(client, headers, entity_id, on="2026-05-01")
    _expense(client, headers, entity_id, on="2026-05-10")

    report = _modelo_130(client, headers, entity_id, quarter=2)

    assert report["ingresos_computables"] == "2000.00"
    assert report["gastos_deducibles"] == "200.00"
    assert report["rendimiento_neto"] == "1800.00"
    assert report["deduccion_dificil_justificacion"] == "90.00"
    assert report["pago_fraccionado"] == "342.00"
    assert report["retenciones_soportadas"] == "300.00"
    assert report["pagos_trimestres_anteriores"] == "21.00"
    assert report["a_ingresar"] == "21.00"


def test_fourth_quarter_nets_all_earlier_payments(setup):
    client, headers, entity_id = setup
    for on in ("2026-02-01", "2026-05-01", "2026-08-01", "2026-11-01"):
        _income(client, headers, entity_id, on=on)
        _expense(client, headers, entity_id, on=on)

    report = _modelo_130(client, headers, entity_id, quarter=4)

    assert report["pagos_trimestres_anteriores"] == "63.00"
    assert report["pago_fraccionado"] == "684.00"
    assert report["retenciones_soportadas"] == "600.00"
    assert report["a_ingresar"] == "21.00"


def test_earlier_year_entries_are_excluded(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="5000.00", on="2025-12-31")
    _income(client, headers, entity_id, on="2026-02-01")

    assert _modelo_130(client, headers, entity_id, quarter=1)["ingresos_computables"] == "1000.00"


def test_amount_to_pay_is_never_negative(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, on="2026-02-01")
    _income(client, headers, entity_id, base="100.00", on="2026-05-01", irpf_withholding_rate="60.00")
    _expense(client, headers, entity_id, base="1000.00", on="2026-05-10")

    report = _modelo_130(client, headers, entity_id, quarter=2)

    assert report["a_ingresar"] == "0.00"


def test_deduction_below_cap_is_five_percent_of_net_income(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00")
    _expense(client, headers, entity_id, base="100.00")

    report = _modelo_130(client, headers, entity_id, quarter=1)

    assert report["rendimiento_neto"] == "900.00"
    assert report["deduccion_dificil_justificacion"] == "45.00"
    assert report["base_pago_fraccionado"] == "855.00"


def test_deduction_is_capped_at_2000_euros(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="100000.00")

    report = _modelo_130(client, headers, entity_id, quarter=1)

    assert report["deduccion_dificil_justificacion"] == "2000.00"
    assert report["base_pago_fraccionado"] == "98000.00"
    assert report["pago_fraccionado"] == "19600.00"


def test_negative_net_income_has_no_deduction_and_no_payment(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="100.00")
    _expense(client, headers, entity_id, base="1000.00")

    report = _modelo_130(client, headers, entity_id, quarter=1)

    assert report["rendimiento_neto"] == "-900.00"
    assert report["deduccion_dificil_justificacion"] == "0.00"
    assert report["base_pago_fraccionado"] == "0.00"
    assert report["pago_fraccionado"] == "0.00"
    assert report["a_ingresar"] == "0.00"


def test_partially_deductible_expense_counts_deductible_base(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id)
    _expense(client, headers, entity_id, base="200.00", deductible_percentage="50.00")

    assert _modelo_130(client, headers, entity_id, quarter=1)["gastos_deducibles"] == "100.00"


def test_empty_quarter_is_all_zero(setup):
    client, headers, entity_id = setup

    report = _modelo_130(client, headers, entity_id, quarter=3)

    assert report["a_ingresar"] == "0.00"
    assert report["pagos_trimestres_anteriores"] == "0.00"
