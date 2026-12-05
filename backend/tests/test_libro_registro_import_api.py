"""POST /entities/{id}/libro-registro/import over HTTP: dry run, real run, refusals and tenant isolation."""

import pytest

from app.core.libro_registro import MAX_FILE_BYTES
from tests.helpers import auth_headers, create_entity
from tests.libro_import_helpers import EXPENSES, altered, sample_bytes

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _upload(client, headers, entity_id, content, dry_run=None, name="2026Z3258831NTTest.xlsx"):
    params = {} if dry_run is None else {"dry_run": str(dry_run).lower()}
    return client.post(
        f"/api/v1/entities/{entity_id}/libro-registro/import",
        files={"file": (name, content, XLSX)},
        params=params,
        headers=headers,
    )


def _counts(client, headers, entity_id):
    incomes = client.get(f"/api/v1/entities/{entity_id}/incomes", headers=headers).json()
    expenses = client.get(f"/api/v1/entities/{entity_id}/expenses", headers=headers).json()
    return len(incomes), len(expenses)


@pytest.fixture
def setup(client):
    headers = auth_headers(client)
    return headers, create_entity(client, headers, nif="Z3258831N")


def test_a_dry_run_reports_and_saves_nothing(client, setup):
    headers, entity = setup
    response = _upload(client, headers, entity, sample_bytes(), dry_run=True)
    assert response.status_code == 200
    body = response.json()
    assert (body["dry_run"], body["saved"]) == (True, False)
    assert body["counts"]["ingresos"] == {"read": 9, "new": 9, "already_present": 0, "different": 0}
    assert body["counts"]["gastos"] == {"read": 47, "new": 47, "already_present": 0, "different": 0}
    assert body["errors"] == []
    assert [(q["year"], q["quarter"]) for q in body["reconciliation"]] == [(2026, 1), (2026, 2), (2026, 3)]
    assert _counts(client, headers, entity) == (0, 0)


def test_no_dry_run_parameter_means_a_dry_run(client, setup):
    headers, entity = setup
    body = _upload(client, headers, entity, sample_bytes()).json()
    assert (body["dry_run"], body["saved"]) == (True, False)
    assert _counts(client, headers, entity) == (0, 0)


def test_a_real_run_saves_the_56_rows_of_the_sample(client, setup):
    headers, entity = setup
    response = _upload(client, headers, entity, sample_bytes(), dry_run=False)
    assert response.status_code == 200
    body = response.json()
    assert (body["dry_run"], body["saved"]) == (False, True)
    assert body["counts"]["ingresos"]["new"] == 9 and body["counts"]["gastos"]["new"] == 47
    assert _counts(client, headers, entity) == (9, 47)


def test_the_saved_rows_are_the_files(client, setup):
    headers, entity = setup
    _upload(client, headers, entity, sample_bytes(), dry_run=False)
    first = client.get(f"/api/v1/entities/{entity}/incomes", headers=headers).json()
    income = next(i for i in first if i["invoice_number"] == "269001")
    assert (income["client_country"], income["operation_type"], income["category"]) == ("EE", "non_subject", "705")
    assert income["irpf_withholding_rate"] == "0.00"
    gastos = client.get(f"/api/v1/entities/{entity}/expenses", headers=headers).json()
    assert {g["category"] for g in gastos} >= {"629", "6294", "642"}
    assert all(g["currency"] == "EUR" for g in gastos)
    assert all(
        g[field] is None for g in gastos
        for field in ("original_amount", "exchange_rate", "exchange_rate_date", "exchange_rate_source")
    )


def test_a_second_upload_adds_nothing(client, setup):
    headers, entity = setup
    _upload(client, headers, entity, sample_bytes(), dry_run=False)
    body = _upload(client, headers, entity, sample_bytes(), dry_run=False).json()
    assert body["saved"] is True
    assert body["counts"]["ingresos"]["already_present"] == 9 and body["counts"]["gastos"]["already_present"] == 47
    assert _counts(client, headers, entity) == (9, 47)


def test_usd_export_import_skips_existing_snapshot_but_new_entity_receives_only_eur(client, setup):
    from tests.test_expense_currencies import USD_EXPENSE

    headers, entity = setup
    fields = {"iae_epigrafe": "763", "activity_code": "A", "activity_type": "05"}
    assert client.patch(f"/api/v1/entities/{entity}", headers=headers, json=fields).status_code == 200
    response = client.post(
        f"/api/v1/entities/{entity}/expenses", headers=headers,
        json={**USD_EXPENSE, "provider_country": "ES", "provider_tax_id": "A58818501", "invoice_number": "USD-1"},
    )
    assert response.status_code == 201
    expense = response.json()
    workbook = client.get(
        f"/api/v1/entities/{entity}/libro-registro/file", headers=headers, params={"year": 2026, "quarter": 4}
    )
    assert workbook.status_code == 200

    same = _upload(client, headers, entity, workbook.content, dry_run=False)
    assert same.status_code == 200, same.text
    assert same.json()["counts"]["gastos"] == {"read": 1, "new": 0, "already_present": 1, "different": 0}
    assert client.get(f"/api/v1/entities/{entity}/expenses/{expense['id']}", headers=headers).json() == expense

    other = create_entity(client, headers, name="Fresh EUR import", nif="Z3258831N")
    imported = _upload(client, headers, other, workbook.content, dry_run=False)
    assert imported.status_code == 200, imported.text
    rows = client.get(f"/api/v1/entities/{other}/expenses", headers=headers).json()
    assert len(rows) == 1
    assert rows[0]["currency"] == "EUR"
    assert all(rows[0][field] is None for field in ("original_amount", "exchange_rate", "exchange_rate_date", "exchange_rate_source"))
    for field in ("base_amount", "iva_amount", "deductible_base_amount", "total_amount"):
        assert rows[0][field] == expense[field]


def test_warnings_are_returned_and_do_not_block(client, setup):
    headers, entity = setup
    body = _upload(client, headers, entity, sample_bytes(), dry_run=False, name="2026Y9999999ZT.xlsx").json()
    assert body["saved"] is True
    reasons = {w["reason"] for w in body["warnings"]}
    assert {"cuota_differs", "account_defaulted", "tax_id_not_vat", "entity_nif_differs", "deductible_rounded"} <= reasons


def test_an_error_is_a_200_on_a_dry_run_and_a_409_on_a_real_run(client, setup):
    headers, entity = setup
    content = altered({(EXPENSES, 5, "fecha_expedicion"): "31/02/2026"})

    dry = _upload(client, headers, entity, content, dry_run=True)
    assert dry.status_code == 200
    assert [(e["sheet"], e["row"], e["reason"]) for e in dry.json()["errors"]] == [("gastos", 5, "date_invalid")]

    real = _upload(client, headers, entity, content, dry_run=False)
    assert real.status_code == 409
    assert real.json()["saved"] is False
    assert real.json()["errors"][0]["reason"] == "date_invalid"
    assert _counts(client, headers, entity) == (0, 0)


def test_a_file_over_4_mb_is_413(client, setup):
    headers, entity = setup
    response = _upload(client, headers, entity, b"x" * (MAX_FILE_BYTES + 10), dry_run=False)
    assert response.status_code == 413
    assert response.json()["reason"] == "file_too_large"


def test_a_file_that_is_not_a_workbook_is_422(client, setup):
    headers, entity = setup
    response = _upload(client, headers, entity, b"a,b\n1,2\n", dry_run=False, name="libro.xlsx")
    assert response.status_code == 422
    assert response.json()["reason"] == "not_a_libro_workbook"


def test_a_workbook_with_other_headers_is_422(client, setup):
    headers, entity = setup
    response = _upload(client, headers, entity, altered({("EXPEDIDAS_INGRESOS", 1, "ejercicio"): "Year"}))
    assert response.status_code == 422
    assert "headers" in response.json()["detail"]


def test_no_file_is_422(client, setup):
    headers, entity = setup
    response = client.post(f"/api/v1/entities/{entity}/libro-registro/import", headers=headers)
    assert response.status_code == 422


def test_a_failure_while_saving_leaves_no_row(client, setup, monkeypatch):
    headers, entity = setup

    def boom(*args, **kwargs):
        raise RuntimeError("the database went away")

    monkeypatch.setattr("app.services.libro_registro_import_ledger.compute_modelo_130", boom)
    with pytest.raises(RuntimeError):
        _upload(client, headers, entity, sample_bytes(), dry_run=False)
    monkeypatch.undo()
    assert _counts(client, headers, entity) == (0, 0)


# --- isolation (task 4.2) ---


@pytest.mark.parametrize("dry_run", [True, False])
def test_another_users_entity_is_404_and_nothing_is_saved(client, setup, dry_run):
    headers, entity = setup
    other = auth_headers(client, email="intruder@example.com")
    response = _upload(client, other, entity, sample_bytes(), dry_run=dry_run)
    assert response.status_code == 404
    assert _counts(client, headers, entity) == (0, 0)


def test_an_unknown_entity_is_the_same_404(client, setup):
    headers, _ = setup
    unknown = "00000000-0000-0000-0000-000000000000"
    assert _upload(client, headers, unknown, sample_bytes(), dry_run=True).status_code == 404


@pytest.mark.parametrize("dry_run", [True, False])
def test_no_token_is_401(client, setup, dry_run):
    _, entity = setup
    response = client.post(
        f"/api/v1/entities/{entity}/libro-registro/import",
        files={"file": ("a.xlsx", sample_bytes(), XLSX)},
        params={"dry_run": str(dry_run).lower()},
    )
    assert response.status_code == 401


def test_an_import_never_touches_another_entitys_rows_or_contacts(client, setup):
    headers, mine = setup
    other_headers = auth_headers(client, email="other@example.com")
    theirs = create_entity(client, other_headers, nif="12345678Z")
    contact = client.post(
        f"/api/v1/entities/{theirs}/contacts",
        json={"name": "Spribe", "tax_id": "EE100000001", "country": "EE"},
        headers=other_headers,
    ).json()

    _upload(client, other_headers, theirs, sample_bytes(), dry_run=False)
    before = _counts(client, other_headers, theirs)
    _upload(client, headers, mine, sample_bytes(), dry_run=False)

    assert _counts(client, other_headers, theirs) == before == (9, 47)
    assert _counts(client, headers, mine) == (9, 47)
    # My rows do not point at the other user's contact, and that contact still counts only its own rows.
    mine_incomes = client.get(f"/api/v1/entities/{mine}/incomes", headers=headers).json()
    assert {i["contact_id"] for i in mine_incomes} == {None}
    listed = client.get(f"/api/v1/entities/{theirs}/contacts", headers=other_headers).json()
    assert next(c for c in listed if c["id"] == contact["id"])["income_count"] == 9
