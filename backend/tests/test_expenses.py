from tests.helpers import auth_headers, create_entity

EXPENSE = {
    "category": "software_y_suscripciones",
    "provider_name": "Cloud Inc",
    "expense_date": "2026-02-10",
    "base_amount": "100.00",
}


def _url(entity_id, suffix=""):
    return f"/api/v1/entities/{entity_id}/expenses{suffix}"


def test_create_returns_computed_amounts(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = client.post(_url(entity_id), json=EXPENSE, headers=headers)

    assert response.status_code == 201
    body = response.json()
    assert body["entity_id"] == entity_id
    assert body["iva_amount"] == "21.00"
    assert body["deductible_base_amount"] == "100.00"
    assert body["total_amount"] == "121.00"


def test_deductible_percentage_limits_deductible_base(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    body = client.post(
        _url(entity_id), json={**EXPENSE, "deductible_percentage": "50.00"}, headers=headers
    ).json()

    assert body["deductible_base_amount"] == "50.00"
    assert body["iva_amount"] == "21.00"


def test_unknown_category_is_rejected(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = client.post(_url(entity_id), json={**EXPENSE, "category": "yates"}, headers=headers)

    assert response.status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_list_orders_by_expense_date_and_scopes_to_entity(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    client.post(_url(entity_id), json={**EXPENSE, "expense_date": "2026-03-01", "provider_name": "B"}, headers=headers)
    client.post(_url(entity_id), json={**EXPENSE, "expense_date": "2026-01-01", "provider_name": "A"}, headers=headers)
    client.post(_url(other_entity_id), json=EXPENSE, headers=headers)

    response = client.get(_url(entity_id), headers=headers)

    assert [expense["provider_name"] for expense in response.json()] == ["A", "B"]


def test_read_single_expense(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = client.post(_url(entity_id), json=EXPENSE, headers=headers).json()["id"]

    response = client.get(_url(entity_id, f"/{expense_id}"), headers=headers)

    assert response.status_code == 200
    assert response.json()["id"] == expense_id


def test_patch_changes_only_given_field_and_recomputes(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = client.post(_url(entity_id), json=EXPENSE, headers=headers).json()["id"]

    response = client.patch(_url(entity_id, f"/{expense_id}"), json={"base_amount": "200.00"}, headers=headers)

    body = response.json()
    assert body["base_amount"] == "200.00"
    assert body["provider_name"] == "Cloud Inc"
    assert body["iva_amount"] == "42.00"


def test_patch_rejects_unknown_category(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = client.post(_url(entity_id), json=EXPENSE, headers=headers).json()["id"]

    response = client.patch(_url(entity_id, f"/{expense_id}"), json={"category": "yates"}, headers=headers)

    assert response.status_code == 422


def test_delete_then_404(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = client.post(_url(entity_id), json=EXPENSE, headers=headers).json()["id"]

    delete_response = client.delete(_url(entity_id, f"/{expense_id}"), headers=headers)

    assert delete_response.status_code == 204
    assert client.get(_url(entity_id, f"/{expense_id}"), headers=headers).status_code == 404
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_requires_authentication(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert client.get(_url(entity_id)).status_code == 401
    assert client.post(_url(entity_id), json=EXPENSE).status_code == 401
