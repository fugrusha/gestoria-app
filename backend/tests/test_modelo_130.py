import itertools
from decimal import Decimal

import pytest

from tests.helpers import auth_headers, create_entity

# The invoice number is unique within an entity, so each helper call needs its own.
_numbers = itertools.count(1)


def _income(client, headers, entity_id, base="1000.00", on="2026-02-01", **extra):
    payload = {"invoice_number": f"N{next(_numbers)}", "issue_date": on, "client_name": "Acme", "base_amount": base, **extra}
    assert client.post(f"/api/v1/entities/{entity_id}/incomes", json=payload, headers=headers).status_code == 201


def _expense(client, headers, entity_id, base="100.00", on="2026-02-10", **extra):
    payload = {
        "category": "6297",
        "provider_name": "Cloud Inc",
        "expense_date": on,
        "base_amount": base,
        **extra,
    }
    assert client.post(f"/api/v1/entities/{entity_id}/expenses", json=payload, headers=headers).status_code == 201


def _asset(client, headers, entity_id, on="2025-08-15", cost="1200.00", annual="300.00", **extra):
    payload = {
        "description": "MacBook Pro",
        "acquisition_date": on,
        "acquisition_cost": cost,
        "annual_amortization_amount": annual,
        **extra,
    }
    response = client.post(f"/api/v1/entities/{entity_id}/assets", json=payload, headers=headers)
    assert response.status_code == 201, response.text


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


def test_amortization_is_added_to_gastos_and_reported_separately(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id)
    _expense(client, headers, entity_id)
    _asset(client, headers, entity_id)  # acquired the year before: 75.00 by the end of Q1

    report = _modelo_130(client, headers, entity_id, quarter=1)

    assert report["amortizaciones"] == "75.00"
    assert report["gastos_deducibles"] == "175.00"
    assert report["rendimiento_neto"] == "825.00"
    assert report["deduccion_dificil_justificacion"] == "41.25"
    assert report["pago_fraccionado"] == "156.75"
    assert report["a_ingresar"] == "6.75"


def test_without_assets_amortization_is_zero_and_nothing_else_moves(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id)
    _expense(client, headers, entity_id)

    report = _modelo_130(client, headers, entity_id, quarter=1)

    assert report["amortizaciones"] == "0.00"
    assert report["gastos_deducibles"] == "100.00"
    assert report["a_ingresar"] == "21.00"


def test_other_entities_assets_are_excluded(client):
    headers = auth_headers(client)
    with_asset = create_entity(client, headers)
    without_asset = create_entity(client, headers, name="Otra", nif="87654321X")
    _asset(client, headers, with_asset)

    assert _modelo_130(client, headers, with_asset, quarter=1)["amortizaciones"] == "75.00"
    assert _modelo_130(client, headers, without_asset, quarter=1)["amortizaciones"] == "0.00"


def test_amortization_of_several_assets_is_summed(setup):
    client, headers, entity_id = setup
    _asset(client, headers, entity_id)
    _asset(client, headers, entity_id, on="2024-03-01", cost="3000.00", annual="400.00", amortization_method="quarterly")

    report = _modelo_130(client, headers, entity_id, quarter=2)

    assert report["amortizaciones"] == "350.00"  # 150.00 + 200.00
    assert report["gastos_deducibles"] == "350.00"


def test_second_quarter_nets_earlier_quarters_that_included_amortization(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, on="2026-02-01")
    _expense(client, headers, entity_id, on="2026-02-10")
    _income(client, headers, entity_id, on="2026-05-01")
    _expense(client, headers, entity_id, on="2026-05-10")
    _asset(client, headers, entity_id)

    first = _modelo_130(client, headers, entity_id, quarter=1)
    second = _modelo_130(client, headers, entity_id, quarter=2)

    assert first["a_ingresar"] == "6.75"
    assert second["amortizaciones"] == "150.00"
    assert second["gastos_deducibles"] == "350.00"
    assert second["pago_fraccionado"] == "313.50"
    assert second["pagos_trimestres_anteriores"] == "6.75"
    assert second["a_ingresar"] == "6.75"


def test_asset_acquired_after_the_period_is_not_counted_yet(setup):
    client, headers, entity_id = setup
    _asset(client, headers, entity_id, on="2026-05-01")

    assert _modelo_130(client, headers, entity_id, quarter=1)["amortizaciones"] == "0.00"
    assert _modelo_130(client, headers, entity_id, quarter=2)["amortizaciones"] == "50.00"  # May and June


def test_method_changes_the_figure(setup):
    client, headers, entity_id = setup
    _asset(client, headers, entity_id, on="2026-08-15", amortization_method="full_year")

    assert _modelo_130(client, headers, entity_id, quarter=3)["amortizaciones"] == "300.00"


def test_deleting_an_asset_removes_its_amortization(setup):
    client, headers, entity_id = setup
    _asset(client, headers, entity_id)
    asset_id = client.get(f"/api/v1/entities/{entity_id}/assets", headers=headers).json()[0]["id"]

    client.delete(f"/api/v1/entities/{entity_id}/assets/{asset_id}", headers=headers)

    assert _modelo_130(client, headers, entity_id, quarter=1)["amortizaciones"] == "0.00"


# --- A gasto that has an asset counts only through the asset's amortization ---


def _laptop(client, headers, entity_id, base="1500.00", on="2026-01-15", annual="300.00"):
    """A gasto with its asset, created together; returns the gasto."""
    payload = {
        "category": "6293",
        "provider_name": "PCComponentes",
        "expense_date": on,
        "base_amount": base,
        "asset": {"annual_amortization_amount": annual},
    }
    response = client.post(f"/api/v1/entities/{entity_id}/expenses", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def test_gasto_with_an_asset_is_deducted_only_through_the_amortization(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="5000.00", on="2026-01-20")
    _laptop(client, headers, entity_id)

    report = _modelo_130(client, headers, entity_id, quarter=1)

    assert report["amortizaciones"] == "75.00"
    assert report["gastos_deducibles"] == "75.00"
    assert report["rendimiento_neto"] == "4925.00"


def test_other_gastos_are_unaffected_by_a_gasto_with_an_asset(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="5000.00", on="2026-01-20")
    _laptop(client, headers, entity_id)
    _expense(client, headers, entity_id, base="100.00", on="2026-02-10")

    assert _modelo_130(client, headers, entity_id, quarter=1)["gastos_deducibles"] == "175.00"


def test_deleting_the_asset_makes_the_gasto_count_in_full_again(setup):
    client, headers, entity_id = setup
    _laptop(client, headers, entity_id)
    asset_id = client.get(f"/api/v1/entities/{entity_id}/assets", headers=headers).json()[0]["id"]

    client.delete(f"/api/v1/entities/{entity_id}/assets/{asset_id}", headers=headers)

    for quarter in (1, 2):
        report = _modelo_130(client, headers, entity_id, quarter=quarter)
        assert report["gastos_deducibles"] == "1500.00"
        assert report["amortizaciones"] == "0.00"


def test_earlier_quarters_are_recomputed_without_the_gastos_base(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="5000.00", on="2026-01-20")
    _laptop(client, headers, entity_id)

    first = _modelo_130(client, headers, entity_id, quarter=1)
    second = _modelo_130(client, headers, entity_id, quarter=2)

    assert second["gastos_deducibles"] == "150.00"
    assert second["amortizaciones"] == "150.00"
    assert second["pagos_trimestres_anteriores"] == first["a_ingresar"]


def test_standalone_asset_still_counts_its_amortization_as_before(setup):
    client, headers, entity_id = setup
    _asset(client, headers, entity_id, on="2026-01-15", cost="1500.00", annual="300.00")
    _expense(client, headers, entity_id, base="100.00", on="2026-02-10")

    report = _modelo_130(client, headers, entity_id, quarter=1)

    assert report["amortizaciones"] == "75.00"
    assert report["gastos_deducibles"] == "175.00"


def test_gasto_with_an_asset_of_another_entity_does_not_leak(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    _laptop(client, headers, other_entity_id)
    _expense(client, headers, entity_id, base="100.00", on="2026-02-10")

    assert _modelo_130(client, headers, entity_id, quarter=1)["gastos_deducibles"] == "100.00"


# --- AEAT's casillas 02 and 03 (see ai-docs/casilla-research.md) ---


def test_casilla_02_and_03_below_the_cap(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00")
    _expense(client, headers, entity_id, base="100.00")

    report = _modelo_130(client, headers, entity_id, quarter=1)

    assert report["deduccion_dificil_justificacion"] == "45.00"
    assert report["gastos_casilla_02"] == "145.00"
    assert report["rendimiento_casilla_03"] == "855.00"
    assert report["base_pago_fraccionado"] == "855.00"


def test_casilla_02_and_03_with_the_deduction_capped(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="100000.00")

    report = _modelo_130(client, headers, entity_id, quarter=1)

    assert report["deduccion_dificil_justificacion"] == "2000.00"
    assert report["gastos_casilla_02"] == "2000.00"
    assert report["rendimiento_casilla_03"] == "98000.00"


def test_casilla_03_is_negative_in_a_loss_quarter_while_the_base_is_floored(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="100.00")
    _expense(client, headers, entity_id, base="300.00")

    report = _modelo_130(client, headers, entity_id, quarter=1)

    assert report["deduccion_dificil_justificacion"] == "0.00"
    assert report["gastos_casilla_02"] == "300.00"
    assert report["rendimiento_casilla_03"] == "-200.00"
    assert report["base_pago_fraccionado"] == "0.00"
    assert report["pago_fraccionado"] == "0.00"


def test_casilla_02_and_03_are_computed_from_year_to_date_totals(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00", on="2026-02-01")
    _expense(client, headers, entity_id, base="100.00", on="2026-02-10")
    _income(client, headers, entity_id, base="2000.00", on="2026-05-01")
    _expense(client, headers, entity_id, base="200.00", on="2026-05-10")

    report = _modelo_130(client, headers, entity_id, quarter=2)

    # Year to date: ingresos 3000.00, gastos 300.00, rendimiento neto 2700.00, deduction 135.00.
    assert report["gastos_casilla_02"] == "435.00"
    assert report["rendimiento_casilla_03"] == "2565.00"


def test_the_existing_figures_keep_their_values(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id)
    _expense(client, headers, entity_id)

    report = _modelo_130(client, headers, entity_id, quarter=1)

    assert {key: report[key] for key in report if not key.endswith(("casilla_02", "casilla_03"))} == {
        "period": "2026-T1",
        "ingresos_computables": "1000.00",
        "gastos_deducibles": "100.00",
        "amortizaciones": "0.00",
        "rendimiento_neto": "900.00",
        "deduccion_dificil_justificacion": "45.00",
        "base_pago_fraccionado": "855.00",
        "pago_fraccionado": "171.00",
        "retenciones_soportadas": "150.00",
        "pagos_trimestres_anteriores": "0.00",
        "a_ingresar": "21.00",
    }


def test_casilla_03_equals_the_base_whenever_the_base_is_positive_and_02_adds_the_deduction(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="5000.00", on="2026-01-20")
    _laptop(client, headers, entity_id)
    _income(client, headers, entity_id, base="800.00", on="2026-04-20")
    _expense(client, headers, entity_id, base="100.00", on="2026-04-25")
    _expense(client, headers, entity_id, base="9000.00", on="2026-10-05")

    for quarter in (1, 2, 3, 4):
        report = _modelo_130(client, headers, entity_id, quarter=quarter)
        gastos = Decimal(report["gastos_deducibles"]) + Decimal(report["deduccion_dificil_justificacion"])
        assert report["gastos_casilla_02"] == str(gastos)
        if Decimal(report["base_pago_fraccionado"]) > 0:
            assert report["rendimiento_casilla_03"] == report["base_pago_fraccionado"]
        else:
            assert Decimal(report["rendimiento_casilla_03"]) <= 0

    # The year does contain a positive and a loss quarter, so both branches ran.
    assert Decimal(_modelo_130(client, headers, entity_id, quarter=4)["rendimiento_casilla_03"]) < 0
    assert Decimal(_modelo_130(client, headers, entity_id, quarter=1)["base_pago_fraccionado"]) > 0
