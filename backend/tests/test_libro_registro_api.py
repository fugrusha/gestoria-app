import io
import itertools
from decimal import Decimal
from urllib.parse import unquote

import openpyxl
import pytest

from tests.helpers import auth_headers

_numbers = itertools.count(1)
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _entity(client, headers, **extra):
    payload = {
        "name": "Acme S.L.",
        "nif": "B12345678",
        "iae_epigrafe": "763",
        "activity_code": "A",
        "activity_type": "05",
        **extra,
    }
    response = client.post("/api/v1/entities", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["id"]


def _income(client, headers, entity_id, base="1000.00", on="2026-02-01", **extra):
    payload = {
        "invoice_number": f"26{next(_numbers):04d}",
        "issue_date": on,
        "client_name": "Cliente S.L.",
        "client_country": "ES",
        "client_tax_id": "B72684988",
        "base_amount": base,
        **extra,
    }
    response = client.post(f"/api/v1/entities/{entity_id}/incomes", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def _expense(client, headers, entity_id, base="100.00", on="2026-02-10", **extra):
    payload = {
        "category": "6297",
        "provider_name": "Cloud Inc",
        "provider_country": "ES",
        "provider_tax_id": "A58818501",
        "invoice_number": f"F{next(_numbers)}",
        "expense_date": on,
        "base_amount": base,
        **extra,
    }
    response = client.post(f"/api/v1/entities/{entity_id}/expenses", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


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
    return response.json()


def _preview(client, headers, entity_id, year=2026, quarter=1):
    response = client.get(
        f"/api/v1/entities/{entity_id}/libro-registro", params={"year": year, "quarter": quarter}, headers=headers
    )
    assert response.status_code == 200, response.text
    return response.json()


def _file(client, headers, entity_id, year=2026, quarter=1):
    return client.get(
        f"/api/v1/entities/{entity_id}/libro-registro/file", params={"year": year, "quarter": quarter}, headers=headers
    )


def _workbook(response):
    assert response.status_code == 200, response.text
    return openpyxl.load_workbook(io.BytesIO(response.content))


def _modelo_130(client, headers, entity_id, quarter, year=2026):
    response = client.get(
        f"/api/v1/entities/{entity_id}/reports/modelo-130", params={"year": year, "quarter": quarter}, headers=headers
    )
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture
def setup(client):
    headers = auth_headers(client)
    return client, headers, _entity(client, headers)


# --- access ---


def test_owner_gets_the_preview(setup):
    client, headers, entity_id = setup
    assert _preview(client, headers, entity_id)["period"] == "2026-T1"


def test_another_users_entity_is_404_for_preview_and_file(client):
    owner = auth_headers(client, email="owner@example.com")
    entity_id = _entity(client, owner)
    other = auth_headers(client, email="other@example.com")
    params = {"year": 2026, "quarter": 1}

    assert client.get(f"/api/v1/entities/{entity_id}/libro-registro", params=params, headers=other).status_code == 404
    assert (
        client.get(f"/api/v1/entities/{entity_id}/libro-registro/file", params=params, headers=other).status_code == 404
    )


def test_an_entity_that_does_not_exist_is_404_like_a_foreign_one(setup):
    client, headers, _ = setup
    missing = "00000000-0000-4000-8000-000000000000"
    response = client.get(
        f"/api/v1/entities/{missing}/libro-registro", params={"year": 2026, "quarter": 1}, headers=headers
    )
    assert response.status_code == 404


def test_no_token_is_401(setup):
    client, _, entity_id = setup
    params = {"year": 2026, "quarter": 1}
    assert client.get(f"/api/v1/entities/{entity_id}/libro-registro", params=params).status_code == 401
    assert client.get(f"/api/v1/entities/{entity_id}/libro-registro/file", params=params).status_code == 401


# --- the period ---


@pytest.mark.parametrize("params", [{"year": 2026, "quarter": 0}, {"year": 2026, "quarter": 5}, {"quarter": 1}, {"year": 2026}])
def test_an_invalid_period_is_422(setup, params):
    client, headers, entity_id = setup
    assert client.get(f"/api/v1/entities/{entity_id}/libro-registro", params=params, headers=headers).status_code == 422
    assert (
        client.get(f"/api/v1/entities/{entity_id}/libro-registro/file", params=params, headers=headers).status_code
        == 422
    )


def test_the_file_is_cumulative_through_the_quarter_and_holds_nothing_outside_it(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, on="2026-01-01")
    _income(client, headers, entity_id, on="2026-06-30")
    _income(client, headers, entity_id, on="2026-07-03")
    _expense(client, headers, entity_id, on="2025-12-31")
    _expense(client, headers, entity_id, on="2026-04-02")

    sheets = _workbook(_file(client, headers, entity_id, quarter=2))

    ingresos, gastos = sheets["EXPEDIDAS_INGRESOS"], sheets["RECIBIDAS_GASTOS"]
    assert [ingresos[f"B{r}"].value for r in range(3, ingresos.max_row + 1)] == ["1T", "2T"]
    assert [gastos[f"B{r}"].value for r in range(3, gastos.max_row + 1)] == ["2T"]
    preview = _preview(client, headers, entity_id, quarter=2)
    assert preview["filas"] == {"ingresos": 2, "gastos": 1, "amortizaciones": 0}


# --- the preview ---


def test_preview_of_a_period_that_can_be_placed_is_ready(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00")
    _expense(client, headers, entity_id, base="100.00")

    preview = _preview(client, headers, entity_id)

    assert preview["ready"] is True and preview["revisar"] == []
    assert preview["filas"] == {"ingresos": 1, "gastos": 1, "amortizaciones": 0}
    assert preview["ingresos_computables"] == "1000.00" and preview["gastos_deducibles"] == "100.00"


def test_preview_carries_the_modelo_130_figures_beside_the_files(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00")
    _expense(client, headers, entity_id, base="100.00")

    preview = _preview(client, headers, entity_id)

    assert preview["modelo_130_ingresos_computables"] == "1000.00"
    assert preview["modelo_130_gastos_deducibles"] == "100.00"


def test_preview_lists_what_cannot_be_placed_with_kind_number_name_date_and_reason(setup):
    client, headers, entity_id = setup
    gasto = _expense(client, headers, entity_id, on="2026-02-10", provider_country=None, invoice_number="INV-9")
    income = _income(client, headers, entity_id, on="2026-02-01", operation_type="exempt")

    preview = _preview(client, headers, entity_id)

    assert preview["ready"] is False
    assert preview["revisar"] == [
        {
            "kind": "income",
            "id": income["id"],
            "number": income["invoice_number"],
            "name": "Cliente S.L.",
            "date": "2026-02-01",
            "reason": "exempt_cause_unknown",
        },
        {
            "kind": "expense",
            "id": gasto["id"],
            "number": "INV-9",
            "name": "Cloud Inc",
            "date": "2026-02-10",
            "reason": "missing_country",
        },
    ]
    # Entries left out of the rows are left out of the file's totals but not of Modelo 130's.
    assert preview["filas"] == {"ingresos": 0, "gastos": 0, "amortizaciones": 0}
    assert preview["modelo_130_gastos_deducibles"] == "100.00"


def test_preview_of_an_entity_without_an_activity_lists_the_entity(client):
    headers = auth_headers(client)
    entity_id = _entity(client, headers, activity_code=None)

    preview = _preview(client, headers, entity_id)

    assert preview["ready"] is False
    assert [(i["kind"], i["id"], i["reason"], i["date"]) for i in preview["revisar"]] == [
        ("entity", entity_id, "entity_activity_missing", None)
    ]


def test_preview_counts_amortization_rows(setup):
    client, headers, entity_id = setup
    _asset(client, headers, entity_id, on="2026-02-15", cost="1200.00", annual="600.00")

    preview = _preview(client, headers, entity_id, quarter=2)

    assert preview["filas"]["amortizaciones"] == 2
    assert preview["gastos_deducibles"] == "250.00"
    assert preview["modelo_130_gastos_deducibles"] == "250.00"


# --- the file ---


def test_the_file_is_refused_with_the_review_list_while_something_is_unplaceable(setup):
    client, headers, entity_id = setup
    gasto = _expense(client, headers, entity_id, provider_country=None)

    response = _file(client, headers, entity_id)

    assert response.status_code == 409
    body = response.json()
    assert body["detail"]
    assert [(i["kind"], i["id"], i["reason"]) for i in body["revisar"]] == [("expense", gasto["id"], "missing_country")]


def test_a_ready_period_returns_an_xlsx_attachment_named_after_the_entity(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00", irpf_withholding_rate="15.00")

    response = _file(client, headers, entity_id)

    assert response.status_code == 200
    assert response.headers["content-type"] == XLSX
    disposition = response.headers["content-disposition"]
    assert disposition.startswith("attachment;")
    assert 'filename="2026B12345678TAcmeSL.xlsx"' in disposition
    assert unquote(disposition.split("filename*=UTF-8''")[1]) == "2026B12345678TAcmeSL.xlsx"
    sheet = _workbook(response)["EXPEDIDAS_INGRESOS"]
    assert (sheet["H3"].value, sheet["AE3"].value, sheet["AF3"].value) == (1000, 15, 150)


def test_a_file_name_with_accents_has_an_ascii_fallback_and_the_real_name_encoded(client):
    headers = auth_headers(client)
    entity_id = _entity(client, headers, name="José Peña")

    disposition = _file(client, headers, entity_id).headers["content-disposition"]

    assert 'filename="2026B12345678TJos_Pe_a.xlsx"' in disposition
    assert unquote(disposition.split("filename*=UTF-8''")[1]) == "2026B12345678TJoséPeña.xlsx"


def test_an_empty_period_gives_a_file_with_only_the_header_rows(setup):
    client, headers, entity_id = setup

    sheets = _workbook(_file(client, headers, entity_id))

    assert sheets["EXPEDIDAS_INGRESOS"].max_row == 2 and sheets["RECIBIDAS_GASTOS"].max_row == 2
    assert _preview(client, headers, entity_id)["filas"] == {"ingresos": 0, "gastos": 0, "amortizaciones": 0}


def test_a_file_over_four_megabytes_is_refused_with_413(setup, monkeypatch):
    client, headers, entity_id = setup
    from app.services import libro_registro_workbook

    monkeypatch.setattr(libro_registro_workbook, "MAX_FILE_BYTES", 10)

    response = _file(client, headers, entity_id)

    assert response.status_code == 413
    assert "too large" in response.json()["detail"]


# --- exporting changes nothing (task 5.2) ---


def _snapshot(client, headers, entity_id):
    base = f"/api/v1/entities/{entity_id}"
    data = {
        name: client.get(f"{base}/{path}", headers=headers).json()
        for name, path in (
            ("incomes", "incomes"),
            ("expenses", "expenses"),
            ("assets", "assets"),
            ("contacts", "contacts"),
        )
    }
    for quarter in (1, 2, 3, 4):
        for model in ("modelo-130", "modelo-303", "modelo-349"):
            data[f"{model}-{quarter}"] = client.get(
                f"{base}/reports/{model}", params={"year": 2026, "quarter": quarter}, headers=headers
            ).json()
    data["modelo-390"] = client.get(f"{base}/reports/modelo-390", params={"year": 2026}, headers=headers).json()
    return data


def _cells(response):
    return {
        sheet.title: [[cell.value for cell in row] for row in sheet.iter_rows()] for sheet in _workbook(response)
    }


def test_requesting_the_preview_and_the_file_changes_no_data_and_no_modelo_figure(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, on="2026-02-01", irpf_withholding_rate="15.00")
    _income(client, headers, entity_id, on="2026-05-01", client_country="DE", client_tax_id="DE123456789",
            operation_type="non_subject")
    _expense(client, headers, entity_id, on="2026-02-10", deductible_percentage="50.00")
    _asset(client, headers, entity_id, on="2026-02-15")
    before = _snapshot(client, headers, entity_id)

    first_preview = _preview(client, headers, entity_id, quarter=2)
    first_file = _file(client, headers, entity_id, quarter=2)
    second_preview = _preview(client, headers, entity_id, quarter=2)
    second_file = _file(client, headers, entity_id, quarter=2)

    assert first_preview == second_preview
    assert _cells(first_file) == _cells(second_file)
    assert _snapshot(client, headers, entity_id) == before


# --- reconciliation with Modelo 130 (task 3.5) ---


def _reconciles(client, headers, entity_id):
    """For every quarter the file's two totals equal Modelo 130's ingresos computables and gastos deducibles,
    and so do the sums of the cells that were written."""
    for quarter in (1, 2, 3, 4):
        preview = _preview(client, headers, entity_id, quarter=quarter)
        report = _modelo_130(client, headers, entity_id, quarter)
        assert preview["ready"] is True, preview["revisar"]
        assert preview["ingresos_computables"] == report["ingresos_computables"], quarter
        assert preview["gastos_deducibles"] == report["gastos_deducibles"], quarter

        sheets = _workbook(_file(client, headers, entity_id, quarter=quarter))
        incomes, gastos = sheets["EXPEDIDAS_INGRESOS"], sheets["RECIBIDAS_GASTOS"]
        written_income = sum(Decimal(str(incomes[f"H{r}"].value)) for r in range(3, incomes.max_row + 1))
        written_gasto = sum(Decimal(str(gastos[f"H{r}"].value or 0)) for r in range(3, gastos.max_row + 1))
        without_amortization = sum(
            Decimal(str(gastos[f"H{r}"].value or 0))
            for r in range(3, gastos.max_row + 1)
            if gastos[f"F{r}"].value != "SF"
        )
        assert written_income == Decimal(report["ingresos_computables"]), quarter
        assert written_gasto == Decimal(report["gastos_deducibles"]), quarter
        if Decimal(report["amortizaciones"]) > 0:
            # The reconciliation is what catches amortization rows going missing.
            assert without_amortization != Decimal(report["gastos_deducibles"]), quarter
            assert written_gasto - without_amortization == Decimal(report["amortizaciones"]), quarter


def test_without_assets_the_totals_equal_modelo_130_with_withholdings_and_partial_deductibility(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00", on="2026-02-01", irpf_withholding_rate="15.00")
    _income(client, headers, entity_id, base="2500.50", on="2026-05-12", irpf_withholding_rate="7.00")
    _income(client, headers, entity_id, base="800.00", on="2026-08-30", operation_type="reverse_charge")
    _expense(client, headers, entity_id, base="100.00", on="2026-02-10", deductible_percentage="50.00")
    _expense(client, headers, entity_id, base="33.33", on="2026-05-10", iva_rate="10.00")
    _expense(client, headers, entity_id, base="500.00", on="2026-10-10", deductible_percentage="0.00")

    _reconciles(client, headers, entity_id)


def test_with_standalone_assets_the_amortization_rows_close_the_gap(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="5000.00", on="2026-02-01")
    _expense(client, headers, entity_id, base="100.00", on="2026-03-10")
    _asset(client, headers, entity_id, on="2025-08-15", cost="1200.00", annual="300.00")
    _asset(client, headers, entity_id, on="2026-02-15", cost="1500.00", annual="600.00", amortization_method="quarterly")
    _asset(client, headers, entity_id, on="2026-05-01", cost="900.00", annual="900.00", amortization_method="full_year")

    _reconciles(client, headers, entity_id)


def test_with_a_linked_asset_the_invoice_is_not_deducted_twice(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="4000.00", on="2026-01-20")
    gasto = _expense(
        client,
        headers,
        entity_id,
        base="1200.00",
        on="2026-02-15",
        asset={"annual_amortization_amount": "600.00", "amortization_method": "monthly"},
    )
    assert gasto["asset_id"] is not None
    _expense(client, headers, entity_id, base="80.00", on="2026-04-02", deductible_percentage="75.00")

    _reconciles(client, headers, entity_id)

    sheet = _workbook(_file(client, headers, entity_id, quarter=1))["RECIBIDAS_GASTOS"]
    rows = {sheet[f"F{r}"].value: r for r in range(3, sheet.max_row + 1)}
    invoice = rows["F1"]
    assert (sheet[f"U{invoice}"].value, sheet[f"G{invoice}"].value, sheet[f"H{invoice}"].value) == ("S", None, None)
    assert sheet[f"G{rows['SF']}"].value == "GY8"


def test_a_foreign_currency_income_is_a_row_in_euros_and_the_file_has_no_currency_column(setup):
    client, headers, entity_id = setup
    payload = {
        "invoice_number": f"26{next(_numbers):04d}",
        "issue_date": "2026-02-01",
        "client_name": "Cliente S.L.",
        "client_country": "ES",
        "client_tax_id": "B72684988",
        "currency": "USD",
        "original_amount": "1000.00",
        "exchange_rate": "1.0840",
        "exchange_rate_date": "2026-01-30",
        "exchange_rate_source": "ecb",
    }
    created = client.post(f"/api/v1/entities/{entity_id}/incomes", json=payload, headers=headers)
    assert created.status_code == 201, created.text

    preview = _preview(client, headers, entity_id)
    sheet = _workbook(_file(client, headers, entity_id))["EXPEDIDAS_INGRESOS"]

    assert preview["filas"]["ingresos"] == 1
    assert preview["ingresos_computables"] == "922.51"
    assert sheet["H3"].value == 922.51
    headers_text = " ".join(str(cell.value or "") for row in sheet.iter_rows(min_row=1, max_row=2) for cell in row)
    assert "USD" not in headers_text and "divisa" not in headers_text.lower() and "cambio" not in headers_text.lower()
    assert sheet.max_row == 3


def test_usd_expenses_and_capitalized_services_reconcile_in_euros_and_ignore_later_lookups(setup):
    from app.api.deps import get_rate_provider
    from app.main import app
    from app.services.libro_registro_workbook import EXPENSE_COLUMNS
    from tests.test_exchange_rates_api import FakeProvider
    from tests.test_expense_currencies import USD_EXPENSE

    client, headers, entity = setup
    for number, extra in (
        ("USD-current", {"deductible_percentage": "50"}),
        ("USD-capital", {"asset": {"annual_amortization_amount": "300.00", "acquisition_date": "2026-01-01"}}),
    ):
        response = client.post(
            f"/api/v1/entities/{entity}/expenses",
            headers=headers,
            json={
                **USD_EXPENSE, "expense_date": "2026-02-10", "invoice_number": number,
                "provider_country": "ES", "provider_tax_id": "A58818501", **extra,
            },
        )
        assert response.status_code == 201, response.text
    _expense(client, headers, entity, base="9.09")
    _reconciles(client, headers, entity)
    sheet = _workbook(_file(client, headers, entity))["RECIBIDAS_GASTOS"]
    columns = {column.field: index for index, column in enumerate(EXPENSE_COLUMNS, 1) if isinstance(column.field, str)}
    for field, expected in (("base_imponible", 922.51), ("cuota_soportada", 193.73), ("cuota_deducible", 96.87), ("gasto_deducible", 461.26)):
        cell = sheet.cell(3, columns[field])
        assert cell.data_type == "n" and cell.value == expected
    assert sheet.max_column == len(EXPENSE_COLUMNS)
    headers_text = " ".join(str(cell.value or "") for row in sheet.iter_rows(min_row=1, max_row=2) for cell in row)
    assert all(word not in headers_text.lower() for word in ("usd", "divisa", "cambio"))
    assert _preview(client, headers, entity)["gastos_deducibles"] == "545.35"

    before = _snapshot(client, headers, entity)
    before_preview = _preview(client, headers, entity)
    before_cells = _cells(_file(client, headers, entity))
    fake = FakeProvider()
    app.dependency_overrides[get_rate_provider] = lambda: fake
    other = auth_headers(client, email="cache-user@example.com")
    lookup = client.get(
        "/api/v1/exchange-rates", headers=other, params={"currency": "USD", "date": "2026-11-13"}
    )
    assert lookup.status_code == 200 and fake.calls == 1
    assert lookup.json()["rate"] != "1.0840"
    assert _snapshot(client, headers, entity) == before
    assert _preview(client, headers, entity) == before_preview
    assert _cells(_file(client, headers, entity)) == before_cells
