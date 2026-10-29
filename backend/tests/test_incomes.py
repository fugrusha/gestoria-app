from tests.helpers import auth_headers, create_entity

INCOME = {
    "invoice_number": "2026-001",
    "issue_date": "2026-02-01",
    "client_name": "Acme Corp",
    "base_amount": "1000.00",
}


def _url(entity_id, suffix=""):
    return f"/api/v1/entities/{entity_id}/incomes{suffix}"


def test_create_returns_computed_amounts(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = client.post(_url(entity_id), json=INCOME, headers=headers)

    assert response.status_code == 201
    body = response.json()
    assert body["entity_id"] == entity_id
    assert body["iva_amount"] == "210.00"
    assert body["irpf_withholding_amount"] == "150.00"
    assert body["total_amount"] == "1060.00"


def test_list_orders_by_issue_date_and_scopes_to_entity(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    client.post(_url(entity_id), json={**INCOME, "issue_date": "2026-03-01", "invoice_number": "B"}, headers=headers)
    client.post(_url(entity_id), json={**INCOME, "issue_date": "2026-01-01", "invoice_number": "A"}, headers=headers)
    client.post(_url(other_entity_id), json=INCOME, headers=headers)

    response = client.get(_url(entity_id), headers=headers)

    assert [income["invoice_number"] for income in response.json()] == ["A", "B"]


def test_read_single_income(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = client.post(_url(entity_id), json=INCOME, headers=headers).json()["id"]

    response = client.get(_url(entity_id, f"/{income_id}"), headers=headers)

    assert response.status_code == 200
    assert response.json()["id"] == income_id


def test_patch_changes_only_given_field_and_recomputes(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = client.post(_url(entity_id), json=INCOME, headers=headers).json()["id"]

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"base_amount": "2000.00"}, headers=headers)

    body = response.json()
    assert body["base_amount"] == "2000.00"
    assert body["client_name"] == "Acme Corp"
    assert body["iva_amount"] == "420.00"


def test_delete_then_404(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = client.post(_url(entity_id), json=INCOME, headers=headers).json()["id"]

    delete_response = client.delete(_url(entity_id, f"/{income_id}"), headers=headers)

    assert delete_response.status_code == 204
    assert client.get(_url(entity_id, f"/{income_id}"), headers=headers).status_code == 404
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_requires_authentication(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert client.get(_url(entity_id)).status_code == 401
    assert client.post(_url(entity_id), json=INCOME).status_code == 401
