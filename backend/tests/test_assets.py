from tests.helpers import auth_headers, create_entity

ASSET = {
    "description": "MacBook Pro",
    "acquisition_date": "2026-01-15",
    "acquisition_cost": "2400.00",
    "annual_amortization_amount": "200.00",
}


def _url(entity_id, suffix=""):
    return f"/api/v1/entities/{entity_id}/assets{suffix}"


def test_create_stores_manual_amortization_as_given(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = client.post(_url(entity_id), json=ASSET, headers=headers)

    assert response.status_code == 201
    body = response.json()
    assert body["entity_id"] == entity_id
    assert body["acquisition_cost"] == "2400.00"
    assert body["annual_amortization_amount"] == "200.00"


def test_list_scopes_to_entity(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    client.post(_url(entity_id), json=ASSET, headers=headers)
    client.post(_url(other_entity_id), json={**ASSET, "description": "Other"}, headers=headers)

    response = client.get(_url(entity_id), headers=headers)

    assert [asset["description"] for asset in response.json()] == ["MacBook Pro"]


def test_read_single_asset(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    asset_id = client.post(_url(entity_id), json=ASSET, headers=headers).json()["id"]

    response = client.get(_url(entity_id, f"/{asset_id}"), headers=headers)

    assert response.status_code == 200
    assert response.json()["id"] == asset_id


def test_patch_changes_only_given_field(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    asset_id = client.post(_url(entity_id), json=ASSET, headers=headers).json()["id"]

    response = client.patch(
        _url(entity_id, f"/{asset_id}"), json={"annual_amortization_amount": "300.00"}, headers=headers
    )

    body = response.json()
    assert body["annual_amortization_amount"] == "300.00"
    assert body["description"] == "MacBook Pro"


def test_delete_then_404(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    asset_id = client.post(_url(entity_id), json=ASSET, headers=headers).json()["id"]

    delete_response = client.delete(_url(entity_id, f"/{asset_id}"), headers=headers)

    assert delete_response.status_code == 204
    assert client.get(_url(entity_id, f"/{asset_id}"), headers=headers).status_code == 404


def test_requires_authentication(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert client.get(_url(entity_id)).status_code == 401
    assert client.post(_url(entity_id), json=ASSET).status_code == 401
