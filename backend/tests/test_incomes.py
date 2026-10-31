import pytest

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


# --- client country (ledger-entries: client country and VAT prefix) ---


def _create(client, headers, entity_id, **fields):
    return client.post(_url(entity_id), json={**INCOME, **fields}, headers=headers)


def _stored(client, headers, entity_id, income_id):
    return client.get(_url(entity_id, f"/{income_id}"), headers=headers).json()


def test_client_country_is_stored_and_returned(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789")

    assert response.status_code == 201
    assert response.json()["client_country"] == "DE"


def test_client_country_is_optional(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id)

    assert response.status_code == 201
    assert response.json()["client_country"] is None


def test_client_country_can_be_cleared_with_null(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="US").json()["id"]

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"client_country": None}, headers=headers)

    assert response.status_code == 200
    assert response.json()["client_country"] is None
    assert _stored(client, headers, entity_id, income_id)["client_country"] is None


@pytest.mark.parametrize("country", ["de", "DEU", "1A", "D", "", " D", "DE "])
def test_malformed_client_country_is_rejected(client, country):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, client_country=country)

    assert response.status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_malformed_client_country_is_rejected_on_patch(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE").json()["id"]

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"client_country": "deu"}, headers=headers)

    assert response.status_code == 422
    assert _stored(client, headers, entity_id, income_id)["client_country"] == "DE"


def test_matching_vat_prefix_is_accepted(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert _create(client, headers, entity_id, client_country="FR", client_tax_id="FR12345678901").status_code == 201


def test_greek_vat_prefix_is_el_not_gr(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert _create(client, headers, entity_id, client_country="GR", client_tax_id="EL123456789").status_code == 201
    assert _create(client, headers, entity_id, client_country="GR", client_tax_id="GR123456789").status_code == 422


def test_mismatching_vat_prefix_is_rejected(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, client_country="DE", client_tax_id="FR12345678901")

    assert response.status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_tax_id_without_a_prefix_is_kept_as_given(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, client_country="DE", client_tax_id="123456789")

    assert response.status_code == 201
    assert response.json()["client_tax_id"] == "123456789"


def test_eu_client_without_tax_id_is_accepted(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert _create(client, headers, entity_id, client_country="DE").status_code == 201


@pytest.mark.parametrize("country", ["US", "ES", "GB"])
def test_other_countries_are_not_checked(client, country):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert _create(client, headers, entity_id, client_country=country, client_tax_id="FR12345678901").status_code == 201


def test_patching_only_the_country_is_judged_against_the_stored_tax_id(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789").json()["id"]

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"client_country": "FR"}, headers=headers)

    assert response.status_code == 422
    stored = _stored(client, headers, entity_id, income_id)
    assert (stored["client_country"], stored["client_tax_id"]) == ("DE", "DE123456789")


def test_patching_only_the_tax_id_is_judged_against_the_stored_country(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789").json()["id"]

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"client_tax_id": "FR12345678901"}, headers=headers)

    assert response.status_code == 422
    assert _stored(client, headers, entity_id, income_id)["client_tax_id"] == "DE123456789"


def test_patching_country_and_tax_id_together_succeeds(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789").json()["id"]

    response = client.patch(
        _url(entity_id, f"/{income_id}"),
        json={"client_country": "FR", "client_tax_id": "FR12345678901"},
        headers=headers,
    )

    assert response.status_code == 200
    assert (response.json()["client_country"], response.json()["client_tax_id"]) == ("FR", "FR12345678901")


def test_clearing_the_country_lifts_the_prefix_check(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789").json()["id"]

    response = client.patch(
        _url(entity_id, f"/{income_id}"), json={"client_country": None, "client_tax_id": "FR1"}, headers=headers
    )

    assert response.status_code == 200
