import pytest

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


def _create(client, headers, entity_id, **overrides):
    return client.post(_url(entity_id), json={**ASSET, **overrides}, headers=headers)


def test_method_defaults_to_monthly(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id)

    assert response.status_code == 201
    assert response.json()["amortization_method"] == "monthly"


def test_method_can_be_chosen_on_create_and_patch(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    created = _create(client, headers, entity_id, amortization_method="quarterly")
    assert created.json()["amortization_method"] == "quarterly"

    patched = client.patch(
        _url(entity_id, f"/{created.json()['id']}"), json={"amortization_method": "full_year"}, headers=headers
    )
    assert patched.status_code == 200
    assert patched.json()["amortization_method"] == "full_year"


def test_unknown_method_is_rejected_and_nothing_stored(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    asset_id = _create(client, headers, entity_id).json()["id"]

    assert _create(client, headers, entity_id, amortization_method="daily").status_code == 422
    patch = client.patch(_url(entity_id, f"/{asset_id}"), json={"amortization_method": "daily"}, headers=headers)
    assert patch.status_code == 422
    assert len(client.get(_url(entity_id), headers=headers).json()) == 1


@pytest.mark.parametrize("cost", ["0.00", "-10.00"])
def test_cost_must_be_above_zero(client, cost):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert _create(client, headers, entity_id, acquisition_cost=cost).status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_negative_amortization_is_rejected_on_create_and_patch(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    asset_id = _create(client, headers, entity_id).json()["id"]

    assert _create(client, headers, entity_id, annual_amortization_amount="-1.00").status_code == 422
    patch = client.patch(
        _url(entity_id, f"/{asset_id}"), json={"annual_amortization_amount": "-1.00"}, headers=headers
    )
    assert patch.status_code == 422


def test_amortization_above_cost_is_rejected_on_create(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, acquisition_cost="1000.00", annual_amortization_amount="1000.01")

    assert response.status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_zero_amortization_is_accepted(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, annual_amortization_amount="0.00")

    assert response.status_code == 201
    assert response.json()["annual_amortization_amount"] == "0.00"


def test_amortization_equal_to_cost_is_accepted(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, acquisition_cost="500.00", annual_amortization_amount="500.00")

    assert response.status_code == 201


def test_patch_amortization_is_judged_against_stored_cost(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    asset_id = _create(client, headers, entity_id, acquisition_cost="1000.00").json()["id"]

    response = client.patch(
        _url(entity_id, f"/{asset_id}"), json={"annual_amortization_amount": "1500.00"}, headers=headers
    )

    assert response.status_code == 422
    stored = client.get(_url(entity_id, f"/{asset_id}"), headers=headers).json()
    assert stored["annual_amortization_amount"] == "200.00"


def test_patch_cost_is_judged_against_stored_amortization(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    asset_id = _create(client, headers, entity_id, annual_amortization_amount="200.00").json()["id"]

    response = client.patch(_url(entity_id, f"/{asset_id}"), json={"acquisition_cost": "150.00"}, headers=headers)

    assert response.status_code == 422
    stored = client.get(_url(entity_id, f"/{asset_id}"), headers=headers).json()
    assert stored["acquisition_cost"] == "2400.00"


def test_patch_both_values_together_is_judged_on_the_pair(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    asset_id = _create(client, headers, entity_id).json()["id"]

    response = client.patch(
        _url(entity_id, f"/{asset_id}"),
        json={"acquisition_cost": "300.00", "annual_amortization_amount": "300.00"},
        headers=headers,
    )

    assert response.status_code == 200


def test_patch_cannot_clear_a_field(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    asset_id = _create(client, headers, entity_id).json()["id"]

    for field in ("description", "acquisition_cost", "amortization_method"):
        response = client.patch(_url(entity_id, f"/{asset_id}"), json={field: None}, headers=headers)
        assert response.status_code == 422, field
