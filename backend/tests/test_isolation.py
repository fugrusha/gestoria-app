import pytest

from tests.helpers import auth_headers, create_entity

PAYLOADS = {
    "incomes": {
        "invoice_number": "2026-001",
        "issue_date": "2026-02-01",
        "client_name": "Acme Corp",
        "base_amount": "1000.00",
    },
    "expenses": {
        "category": "6297",
        "provider_name": "Cloud Inc",
        "expense_date": "2026-02-10",
        "base_amount": "100.00",
    },
    "assets": {
        "description": "MacBook Pro",
        "acquisition_date": "2026-01-15",
        "acquisition_cost": "2400.00",
        "annual_amortization_amount": "200.00",
    },
    "contacts": {"name": "Acme GmbH", "tax_id": "DE123456789", "country": "DE"},
    "bank-accounts": {"iban": "ES9121000418450200051332", "label": "Principal"},
}
PATCHES = {
    "incomes": {"client_name": "Hijacked"},
    "expenses": {"provider_name": "Hijacked"},
    "assets": {"description": "Hijacked"},
    "contacts": {"name": "Hijacked"},
    "bank-accounts": {"label": "Hijacked"},
}
REPORTS = ["modelo-130", "modelo-303", "modelo-390"]


@pytest.fixture
def tenants(client):
    owner = auth_headers(client, email="owner@example.com")
    intruder = auth_headers(client, email="intruder@example.com")
    entity_id = create_entity(client, owner)
    return owner, intruder, entity_id


@pytest.mark.parametrize("kind", PAYLOADS)
def test_isolation_other_users_entity_routes_return_404(client, tenants, kind):
    owner, intruder, entity_id = tenants
    entry_id = client.post(f"/api/v1/entities/{entity_id}/{kind}", json=PAYLOADS[kind], headers=owner).json()["id"]
    base = f"/api/v1/entities/{entity_id}/{kind}"

    assert client.get(base, headers=intruder).status_code == 404
    assert client.post(base, json=PAYLOADS[kind], headers=intruder).status_code == 404
    assert client.get(f"{base}/{entry_id}", headers=intruder).status_code == 404
    assert client.patch(f"{base}/{entry_id}", json=PATCHES[kind], headers=intruder).status_code == 404
    assert client.delete(f"{base}/{entry_id}", headers=intruder).status_code == 404

    untouched = client.get(f"{base}/{entry_id}", headers=owner)
    assert untouched.status_code == 200
    assert "Hijacked" not in untouched.text


@pytest.mark.parametrize("kind", PAYLOADS)
def test_isolation_entry_id_under_wrong_owned_entity_returns_404(client, kind):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    entry_id = client.post(f"/api/v1/entities/{entity_id}/{kind}", json=PAYLOADS[kind], headers=headers).json()["id"]
    wrong = f"/api/v1/entities/{other_entity_id}/{kind}/{entry_id}"

    assert client.get(wrong, headers=headers).status_code == 404
    assert client.patch(wrong, json=PATCHES[kind], headers=headers).status_code == 404
    assert client.delete(wrong, headers=headers).status_code == 404
    assert client.get(f"/api/v1/entities/{entity_id}/{kind}/{entry_id}", headers=headers).status_code == 200


@pytest.mark.parametrize("report", REPORTS)
def test_isolation_other_users_reports_return_404(client, tenants, report):
    _, intruder, entity_id = tenants

    response = client.get(
        f"/api/v1/entities/{entity_id}/reports/{report}", params={"year": 2026, "quarter": 1}, headers=intruder
    )

    assert response.status_code == 404


@pytest.mark.parametrize("kind", [*PAYLOADS, *(f"reports/{report}" for report in REPORTS)])
def test_isolation_unauthenticated_requests_return_401(client, tenants, kind):
    _, _, entity_id = tenants

    response = client.get(f"/api/v1/entities/{entity_id}/{kind}", params={"year": 2026, "quarter": 1})

    assert response.status_code == 401


def test_isolation_other_users_entity_itself_returns_404(client, tenants):
    owner, intruder, entity_id = tenants
    base = f"/api/v1/entities/{entity_id}"

    assert client.get(base, headers=intruder).status_code == 404
    assert client.patch(base, json={"name": "Hijacked"}, headers=intruder).status_code == 404
    assert client.get(f"{base}/summary", headers=intruder).status_code == 404
    assert client.delete(base, headers=intruder).status_code == 404

    untouched = client.get(base, headers=owner)
    assert untouched.status_code == 200
    assert untouched.json()["name"] == "Mi actividad"


def test_isolation_entity_list_contains_only_own_entities(client, tenants):
    owner, intruder, entity_id = tenants
    own = create_entity(client, intruder, name="Intruder activity", nif="99999999R")

    assert [entity["id"] for entity in client.get("/api/v1/entities", headers=intruder).json()] == [own]
    assert [entity["id"] for entity in client.get("/api/v1/entities", headers=owner).json()] == [entity_id]
