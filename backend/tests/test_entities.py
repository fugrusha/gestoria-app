import pytest
from sqlalchemy import func, select

from app.models.asset import Asset
from app.models.bank_account import BankAccount
from app.models.contact import Contact
from app.models.entity import LegalEntity
from app.models.expense import Expense
from app.models.income import Income
from tests.conftest import TestingSessionLocal

INCOME = {
    "invoice_number": "2026-001",
    "issue_date": "2026-02-01",
    "client_name": "Acme Corp",
    "base_amount": "1000.00",
}
EXPENSE = {
    "category": "6297",
    "provider_name": "Cloud Inc",
    "expense_date": "2026-02-10",
    "base_amount": "100.00",
}
ASSET = {
    "description": "MacBook Pro",
    "acquisition_date": "2026-01-15",
    "acquisition_cost": "2400.00",
    "annual_amortization_amount": "200.00",
}
ASSET_LINK = {"annual_amortization_amount": "20.00"}


def _count(model):
    with TestingSessionLocal() as session:
        return session.scalar(select(func.count()).select_from(model))


def _auth_headers(client, email="freelancer@example.com", password="s3cret-pass"):
    client.post("/api/v1/auth/register", json={"email": email, "password": password})
    login_response = client.post("/api/v1/auth/login", data={"username": email, "password": password})
    token = login_response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_register_and_login(client):
    register_response = client.post(
        "/api/v1/auth/register",
        json={"email": "new@example.com", "password": "s3cret-pass"},
    )
    assert register_response.status_code == 201

    login_response = client.post(
        "/api/v1/auth/login",
        data={"username": "new@example.com", "password": "s3cret-pass"},
    )
    assert login_response.status_code == 200
    assert "access_token" in login_response.json()


def test_create_and_list_entity(client):
    headers = _auth_headers(client)

    create_response = client.post(
        "/api/v1/entities",
        json={"name": "Mi actividad", "nif": "12345678Z", "cnae_code": "6210"},
        headers=headers,
    )
    assert create_response.status_code == 201
    entity_id = create_response.json()["id"]

    list_response = client.get("/api/v1/entities", headers=headers)
    assert list_response.status_code == 200
    assert [entity["id"] for entity in list_response.json()] == [entity_id]


def test_entity_isolation_between_users(client):
    owner_headers = _auth_headers(client, email="owner@example.com")
    other_headers = _auth_headers(client, email="other@example.com")

    create_response = client.post(
        "/api/v1/entities",
        json={"name": "Owner activity", "nif": "11111111A"},
        headers=owner_headers,
    )
    entity_id = create_response.json()["id"]

    other_response = client.get(f"/api/v1/entities/{entity_id}", headers=other_headers)
    assert other_response.status_code == 404


def test_income_and_expense_feed_modelo_130(client):
    headers = _auth_headers(client)
    entity_id = client.post(
        "/api/v1/entities",
        json={"name": "Mi actividad", "nif": "12345678Z"},
        headers=headers,
    ).json()["id"]

    client.post(
        f"/api/v1/entities/{entity_id}/incomes",
        json={
            "invoice_number": "2026-001",
            "issue_date": "2026-02-01",
            "client_name": "Acme Corp",
            "base_amount": "1000.00",
        },
        headers=headers,
    )
    client.post(
        f"/api/v1/entities/{entity_id}/expenses",
        json={
            "category": "6297",
            "provider_name": "Cloud Inc",
            "expense_date": "2026-02-10",
            "base_amount": "100.00",
        },
        headers=headers,
    )

    report = client.get(
        f"/api/v1/entities/{entity_id}/reports/modelo-130",
        params={"year": 2026, "quarter": 1},
        headers=headers,
    ).json()

    assert report["ingresos_computables"] == "1000.00"
    assert report["gastos_deducibles"] == "100.00"
    assert report["rendimiento_neto"] == "900.00"
    assert report["deduccion_dificil_justificacion"] == "45.00"
    assert report["base_pago_fraccionado"] == "855.00"
    assert report["pago_fraccionado"] == "171.00"
    assert report["retenciones_soportadas"] == "150.00"
    assert report["pagos_trimestres_anteriores"] == "0.00"
    assert report["a_ingresar"] == "21.00"


# --- invoice details, identity edits, summary and delete (add-entity-settings) ---

DETAILS = {
    "address": "Calle Mayor 1\n28013 Madrid",
    "email": "factura@example.com",
    "phone": "+34 600 000 000",
}


ACCOUNT_IBANS = ["ES9121000418450200051332", "DE89370400440532013000", "GB82WEST12345698765432"]


def _entity(client, headers, **extra):
    payload = {"name": "Mi actividad", "nif": "12345678Z", **extra}
    return client.post("/api/v1/entities", json=payload, headers=headers).json()["id"]


def test_entity_created_without_invoice_details_has_them_empty(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)

    entity = client.get(f"/api/v1/entities/{entity_id}", headers=headers).json()

    for field in DETAILS:
        assert entity[field] is None


def test_invoice_details_are_stored_trimmed_with_address_lines_intact(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)

    response = client.patch(
        f"/api/v1/entities/{entity_id}",
        json={field: f"  {value}  " for field, value in DETAILS.items()},
        headers=headers,
    )

    assert response.status_code == 200
    assert {field: response.json()[field] for field in DETAILS} == DETAILS
    assert client.get(f"/api/v1/entities/{entity_id}", headers=headers).json()["address"] == DETAILS["address"]


def test_invoice_details_can_be_set_on_create(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers, **DETAILS)

    entity = client.get(f"/api/v1/entities/{entity_id}", headers=headers).json()

    assert {field: entity[field] for field in DETAILS} == DETAILS


def test_null_clears_an_invoice_detail_and_leaves_the_rest(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers, **DETAILS)

    response = client.patch(f"/api/v1/entities/{entity_id}", json={"phone": None}, headers=headers)

    assert response.status_code == 200
    entity = response.json()
    assert entity["phone"] is None
    assert {field: entity[field] for field in DETAILS if field != "phone"} == {
        field: value for field, value in DETAILS.items() if field != "phone"
    }
    assert entity["name"] == "Mi actividad"


def test_oversize_invoice_detail_is_rejected(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)

    response = client.patch(f"/api/v1/entities/{entity_id}", json={"email": "e" * 256}, headers=headers)

    assert response.status_code == 422


def test_an_iban_sent_on_create_or_update_is_neither_stored_nor_returned(client):
    headers = _auth_headers(client)
    created = client.post(
        "/api/v1/entities",
        json={"name": "Mi actividad", "nif": "12345678Z", "iban": "ES9121000418450200051332"},
        headers=headers,
    )
    assert created.status_code == 201
    assert "iban" not in created.json()
    entity_id = created.json()["id"]

    updated = client.patch(f"/api/v1/entities/{entity_id}", json={"iban": "ES9121000418450200051332"}, headers=headers)

    assert updated.status_code == 200
    assert "iban" not in updated.json()
    assert "iban" not in client.get(f"/api/v1/entities/{entity_id}", headers=headers).json()
    assert not hasattr(LegalEntity, "iban")


def test_nif_can_be_corrected_without_touching_the_ledgers(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)
    client.post(f"/api/v1/entities/{entity_id}/incomes", json=INCOME, headers=headers)
    client.post(f"/api/v1/entities/{entity_id}/contacts", json={"name": "Acme"}, headers=headers)

    response = client.patch(f"/api/v1/entities/{entity_id}", json={"nif": "87654321X"}, headers=headers)

    assert response.status_code == 200
    assert response.json()["nif"] == "87654321X"
    assert len(client.get(f"/api/v1/entities/{entity_id}/incomes", headers=headers).json()) == 1
    assert len(client.get(f"/api/v1/entities/{entity_id}/contacts", headers=headers).json()) == 1


def test_partial_update_changes_only_the_fields_sent(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers, cnae_code="6210", **DETAILS)

    entity = client.patch(f"/api/v1/entities/{entity_id}", json={"phone": "911 111 111"}, headers=headers).json()

    assert entity["phone"] == "911 111 111"
    assert entity["name"] == "Mi actividad"
    assert entity["nif"] == "12345678Z"
    assert entity["cnae_code"] == "6210"
    assert entity["address"] == DETAILS["address"]


@pytest.mark.parametrize("field", ["name", "nif"])
def test_required_identity_field_cannot_be_nulled(client, field):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)

    response = client.patch(f"/api/v1/entities/{entity_id}", json={field: None}, headers=headers)

    assert response.status_code == 422
    entity = client.get(f"/api/v1/entities/{entity_id}", headers=headers).json()
    assert entity["name"] == "Mi actividad"
    assert entity["nif"] == "12345678Z"


def _fill(client, headers, entity_id, incomes=0, expenses=0, assets=0, contacts=0, accounts=0):
    for number in range(incomes):
        client.post(
            f"/api/v1/entities/{entity_id}/incomes", json={**INCOME, "invoice_number": f"2026-{number}"}, headers=headers
        )
    for _ in range(expenses):
        client.post(f"/api/v1/entities/{entity_id}/expenses", json=EXPENSE, headers=headers)
    for _ in range(assets):
        client.post(f"/api/v1/entities/{entity_id}/assets", json=ASSET, headers=headers)
    for number in range(contacts):
        client.post(f"/api/v1/entities/{entity_id}/contacts", json={"name": f"Contact {number}"}, headers=headers)
    for iban in ACCOUNT_IBANS[:accounts]:
        client.post(f"/api/v1/entities/{entity_id}/bank-accounts", json={"iban": iban}, headers=headers)


def _summary(client, headers, entity_id):
    response = client.get(f"/api/v1/entities/{entity_id}/summary", headers=headers)
    assert response.status_code == 200
    return response.json()


def test_summary_counts_what_the_entity_holds(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)
    _fill(client, headers, entity_id, incomes=3, expenses=2, assets=1, contacts=4, accounts=2)

    assert _summary(client, headers, entity_id) == {
        "income_count": 3,
        "expense_count": 2,
        "asset_count": 1,
        "contact_count": 4,
        "account_count": 2,
    }


def test_summary_of_an_empty_entity_is_all_zero(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)

    assert _summary(client, headers, entity_id) == {
        "income_count": 0,
        "expense_count": 0,
        "asset_count": 0,
        "contact_count": 0,
        "account_count": 0,
    }


def test_summary_counts_only_its_own_entity(client):
    headers = _auth_headers(client)
    first = _entity(client, headers)
    second = _entity(client, headers, name="Otra", nif="87654321X")
    _fill(client, headers, first, incomes=3, accounts=3)
    _fill(client, headers, second, incomes=1, contacts=2, accounts=1)

    assert _summary(client, headers, first)["income_count"] == 3
    assert _summary(client, headers, first)["account_count"] == 3
    assert _summary(client, headers, second)["income_count"] == 1
    assert _summary(client, headers, second)["contact_count"] == 2
    assert _summary(client, headers, second)["account_count"] == 1


def test_delete_removes_the_entity_and_everything_it_owns(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)
    _fill(client, headers, entity_id, incomes=2, expenses=2, assets=1, contacts=2, accounts=2)

    assert client.delete(f"/api/v1/entities/{entity_id}", headers=headers).status_code == 204

    assert client.get(f"/api/v1/entities/{entity_id}", headers=headers).status_code == 404
    assert client.get("/api/v1/entities", headers=headers).json() == []


def test_delete_leaves_no_orphan_rows_behind(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)
    _fill(client, headers, entity_id, incomes=2, expenses=2, assets=1, contacts=2, accounts=2)

    client.delete(f"/api/v1/entities/{entity_id}", headers=headers)

    for model in (Income, Expense, Asset, Contact, BankAccount):
        assert _count(model) == 0


def test_delete_succeeds_for_an_asset_linked_to_a_gasto(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)
    response = client.post(
        f"/api/v1/entities/{entity_id}/expenses", json={**EXPENSE, "asset": ASSET_LINK}, headers=headers
    )
    assert response.status_code == 201, response.text
    assert response.json()["asset_id"] is not None

    assert client.delete(f"/api/v1/entities/{entity_id}", headers=headers).status_code == 204

    assert _count(Expense) == 0
    assert _count(Asset) == 0


def test_delete_spares_the_users_other_entity(client):
    headers = _auth_headers(client)
    doomed = _entity(client, headers)
    kept = _entity(client, headers, name="Otra", nif="87654321X")
    _fill(client, headers, doomed, incomes=2, contacts=1, accounts=2)
    _fill(client, headers, kept, incomes=1, expenses=1, assets=1, contacts=1, accounts=1)

    client.delete(f"/api/v1/entities/{doomed}", headers=headers)

    assert [entity["id"] for entity in client.get("/api/v1/entities", headers=headers).json()] == [kept]
    assert _summary(client, headers, kept) == {
        "income_count": 1,
        "expense_count": 1,
        "asset_count": 1,
        "contact_count": 1,
        "account_count": 1,
    }
    assert _count(BankAccount) == 1


# --- activity details ----------------------------------------------------------------------------

ACTIVITY = {"activity_code": "A", "activity_type": "05"}


def test_entity_created_without_activity_details_has_them_empty(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)

    entity = client.get(f"/api/v1/entities/{entity_id}", headers=headers).json()

    assert entity["activity_code"] is None
    assert entity["activity_type"] is None


def test_activity_details_are_stored_trimmed(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)

    response = client.patch(
        f"/api/v1/entities/{entity_id}", json={"activity_code": " A ", "activity_type": " 05 "}, headers=headers
    )

    assert response.status_code == 200
    assert {field: response.json()[field] for field in ACTIVITY} == ACTIVITY
    assert client.get(f"/api/v1/entities/{entity_id}", headers=headers).json()["activity_type"] == "05"


def test_activity_details_can_be_set_on_create(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers, **ACTIVITY)

    entity = client.get(f"/api/v1/entities/{entity_id}", headers=headers).json()

    assert {field: entity[field] for field in ACTIVITY} == ACTIVITY


def test_null_clears_an_activity_detail_and_leaves_the_rest(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers, **ACTIVITY, **DETAILS)

    response = client.patch(f"/api/v1/entities/{entity_id}", json={"activity_type": None}, headers=headers)

    assert response.status_code == 200
    entity = response.json()
    assert entity["activity_type"] is None
    assert entity["activity_code"] == "A"
    assert entity["address"] == DETAILS["address"]
    assert entity["name"] == "Mi actividad"


def test_blank_activity_detail_is_stored_as_null(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers, **ACTIVITY)

    response = client.patch(f"/api/v1/entities/{entity_id}", json={"activity_code": "   "}, headers=headers)

    assert response.status_code == 200
    assert response.json()["activity_code"] is None
    assert client.get(f"/api/v1/entities/{entity_id}", headers=headers).json()["activity_code"] is None


@pytest.mark.parametrize("field", ["activity_code", "activity_type"])
def test_oversize_activity_detail_is_rejected(client, field):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers, **ACTIVITY)

    on_update = client.patch(f"/api/v1/entities/{entity_id}", json={field: "123456"}, headers=headers)
    on_create = client.post("/api/v1/entities", json={"name": "Otra", "nif": "87654321X", field: "123456"}, headers=headers)

    assert on_update.status_code == 422
    assert on_create.status_code == 422
    assert client.get(f"/api/v1/entities/{entity_id}", headers=headers).json()[field] == ACTIVITY[field]
    assert len(client.get("/api/v1/entities", headers=headers).json()) == 1


def test_five_character_activity_detail_is_accepted(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)

    response = client.patch(f"/api/v1/entities/{entity_id}", json={"activity_code": "12345"}, headers=headers)

    assert response.status_code == 200


def test_updating_only_the_activity_code_changes_nothing_else(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers, cnae_code="6210", **ACTIVITY, **DETAILS)

    entity = client.patch(f"/api/v1/entities/{entity_id}", json={"activity_code": "B"}, headers=headers).json()

    assert entity["activity_code"] == "B"
    assert entity["activity_type"] == "05"
    assert entity["cnae_code"] == "6210"
    assert entity["nif"] == "12345678Z"
    assert {field: entity[field] for field in DETAILS} == DETAILS


def test_activity_details_do_not_move_a_report(client):
    headers = _auth_headers(client)
    entity_id = _entity(client, headers)
    client.post(f"/api/v1/entities/{entity_id}/incomes", json=INCOME, headers=headers)
    client.post(f"/api/v1/entities/{entity_id}/expenses", json=EXPENSE, headers=headers)
    reports = f"/api/v1/entities/{entity_id}/reports"
    params = {"year": 2026, "quarter": 1}
    before = [client.get(f"{reports}/{name}", params=params, headers=headers).json() for name in ("modelo-130", "modelo-303")]

    client.patch(f"/api/v1/entities/{entity_id}", json=ACTIVITY, headers=headers)

    after = [client.get(f"{reports}/{name}", params=params, headers=headers).json() for name in ("modelo-130", "modelo-303")]
    assert after == before
