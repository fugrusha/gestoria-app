import pytest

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


# --- provider invoice number, provider country and invoice type ---------------------------------


def _create(client, headers, entity_id, **overrides):
    return client.post(_url(entity_id), json={**EXPENSE, **overrides}, headers=headers)


def _patch(client, headers, entity_id, expense_id, **changes):
    return client.patch(_url(entity_id, f"/{expense_id}"), json=changes, headers=headers)


def _stored(client, headers, entity_id, expense_id):
    return client.get(_url(entity_id, f"/{expense_id}"), headers=headers).json()


def _modelos(client, headers, entity_id):
    base = f"/api/v1/entities/{entity_id}/reports"
    return [
        client.get(f"{base}/modelo-130", params={"year": 2026, "quarter": 1}, headers=headers).json(),
        client.get(f"{base}/modelo-303", params={"year": 2026, "quarter": 1}, headers=headers).json(),
        client.get(f"{base}/modelo-390", params={"year": 2026}, headers=headers).json(),
    ]


def test_invoice_number_is_stored_trimmed_and_returned(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, invoice_number=" INV-1407 ")

    assert response.status_code == 201
    assert response.json()["invoice_number"] == "INV-1407"


def test_invoice_number_is_optional(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id)

    assert response.status_code == 201
    assert response.json()["invoice_number"] is None


def test_the_same_invoice_number_can_be_used_twice(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    first = _create(client, headers, entity_id, invoice_number="57")
    second = _create(client, headers, entity_id, invoice_number="57", provider_name="Otro")

    assert first.status_code == 201
    assert second.status_code == 201


def test_invoice_number_can_be_cleared_with_null(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = _create(client, headers, entity_id, invoice_number="57").json()["id"]

    response = _patch(client, headers, entity_id, expense_id, invoice_number=None)

    assert response.status_code == 200
    assert response.json()["invoice_number"] is None
    assert response.json()["provider_name"] == "Cloud Inc"
    assert _stored(client, headers, entity_id, expense_id)["invoice_number"] is None


def test_blank_invoice_number_is_stored_as_null(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    created = _create(client, headers, entity_id, invoice_number="   ")
    patched = _patch(client, headers, entity_id, created.json()["id"], invoice_number="  ")

    assert created.json()["invoice_number"] is None
    assert patched.json()["invoice_number"] is None


def test_invoice_number_of_51_characters_is_rejected(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = _create(client, headers, entity_id, invoice_number="57").json()["id"]

    on_create = _create(client, headers, entity_id, invoice_number="9" * 51)
    on_patch = _patch(client, headers, entity_id, expense_id, invoice_number="9" * 51)

    assert on_create.status_code == 422
    assert on_patch.status_code == 422
    assert len(client.get(_url(entity_id), headers=headers).json()) == 1
    assert _stored(client, headers, entity_id, expense_id)["invoice_number"] == "57"


def test_invoice_number_of_50_characters_is_accepted(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, invoice_number="9" * 50)

    assert response.status_code == 201


def test_provider_country_is_stored_and_returned(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, provider_country="US")

    assert response.status_code == 201
    assert response.json()["provider_country"] == "US"


def test_provider_country_is_optional(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id)

    assert response.status_code == 201
    assert response.json()["provider_country"] is None


def test_provider_country_can_be_cleared_with_null(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = _create(client, headers, entity_id, provider_country="US").json()["id"]

    response = _patch(client, headers, entity_id, expense_id, provider_country=None)

    assert response.status_code == 200
    assert response.json()["provider_country"] is None
    assert _stored(client, headers, entity_id, expense_id)["provider_country"] is None


@pytest.mark.parametrize("country", ["us", "USA", "1A", "U", "", " U", "US "])
def test_malformed_provider_country_is_rejected(client, country):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = _create(client, headers, entity_id, provider_country="US").json()["id"]

    on_create = _create(client, headers, entity_id, provider_country=country)
    on_patch = _patch(client, headers, entity_id, expense_id, provider_country=country)

    assert on_create.status_code == 422
    assert on_patch.status_code == 422
    assert len(client.get(_url(entity_id), headers=headers).json()) == 1
    assert _stored(client, headers, entity_id, expense_id)["provider_country"] == "US"


def test_invoice_type_defaults_to_f1(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id)

    assert response.status_code == 201
    assert response.json()["invoice_type"] == "F1"


def test_simplified_invoice_type_is_stored_on_create_and_patch(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    created = _create(client, headers, entity_id, invoice_type="F2")
    other_id = _create(client, headers, entity_id).json()["id"]

    patched = _patch(client, headers, entity_id, other_id, invoice_type="F2")

    assert created.json()["invoice_type"] == "F2"
    assert patched.json()["invoice_type"] == "F2"
    assert _stored(client, headers, entity_id, other_id)["invoice_type"] == "F2"


@pytest.mark.parametrize("invoice_type", ["R1", "f1", "", "F3"])
def test_unknown_invoice_type_is_rejected(client, invoice_type):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = _create(client, headers, entity_id).json()["id"]

    on_create = _create(client, headers, entity_id, invoice_type=invoice_type)
    on_patch = _patch(client, headers, entity_id, expense_id, invoice_type=invoice_type)

    assert on_create.status_code == 422
    assert on_patch.status_code == 422
    assert len(client.get(_url(entity_id), headers=headers).json()) == 1
    assert _stored(client, headers, entity_id, expense_id)["invoice_type"] == "F1"


def test_invoice_type_cannot_be_cleared(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = _create(client, headers, entity_id, invoice_type="F2").json()["id"]

    response = _patch(client, headers, entity_id, expense_id, invoice_type=None)

    assert response.status_code == 422
    assert _stored(client, headers, entity_id, expense_id)["invoice_type"] == "F2"


def test_new_fields_leave_amounts_and_reports_unchanged(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = _create(client, headers, entity_id, provider_tax_id="IE9740425P").json()["id"]
    amounts_before = _stored(client, headers, entity_id, expense_id)
    reports_before = _modelos(client, headers, entity_id)

    changed = _patch(
        client,
        headers,
        entity_id,
        expense_id,
        invoice_number="781209600187",
        provider_country="IE",
        invoice_type="F2",
    )

    assert changed.status_code == 200
    amounts_after = _stored(client, headers, entity_id, expense_id)
    for field in ("base_amount", "iva_amount", "deductible_base_amount", "total_amount"):
        assert amounts_after[field] == amounts_before[field]
    assert _modelos(client, headers, entity_id) == reports_before


# --- the provider VAT number matches the country of an EU provider ------------------------------


def test_matching_provider_vat_prefix_is_accepted(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, provider_country="IE", provider_tax_id="IE9740425P")

    assert response.status_code == 201


def test_greek_provider_uses_the_el_prefix(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    accepted = _create(client, headers, entity_id, provider_country="GR", provider_tax_id="EL123456789")
    rejected = _create(client, headers, entity_id, provider_country="GR", provider_tax_id="GR123456789")

    assert accepted.status_code == 201
    assert rejected.status_code == 422
    assert len(client.get(_url(entity_id), headers=headers).json()) == 1


def test_mismatching_provider_vat_prefix_is_rejected(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, provider_country="DE", provider_tax_id="FR12345678901")

    assert response.status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_provider_tax_id_without_a_prefix_is_not_guessed(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, provider_country="DE", provider_tax_id="123456789")

    assert response.status_code == 201
    assert response.json()["provider_tax_id"] == "123456789"


def test_provider_country_without_a_tax_id_is_accepted(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert _create(client, headers, entity_id, provider_country="DE").status_code == 201


@pytest.mark.parametrize("country", ["US", "ES"])
def test_other_provider_countries_are_not_checked(client, country):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, provider_country=country, provider_tax_id="PMB 90375")

    assert response.status_code == 201


def test_patching_only_the_country_is_judged_against_the_stored_tax_id(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = _create(client, headers, entity_id, provider_country="DE", provider_tax_id="DE123456789").json()["id"]

    response = _patch(client, headers, entity_id, expense_id, provider_country="FR")

    assert response.status_code == 422
    stored = _stored(client, headers, entity_id, expense_id)
    assert stored["provider_country"] == "DE"
    assert stored["provider_tax_id"] == "DE123456789"


def test_patching_only_the_tax_id_is_judged_against_the_stored_country(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = _create(client, headers, entity_id, provider_country="DE").json()["id"]

    response = _patch(client, headers, entity_id, expense_id, provider_tax_id="FR12345678901")

    assert response.status_code == 422
    stored = _stored(client, headers, entity_id, expense_id)
    assert stored["provider_country"] == "DE"
    assert stored["provider_tax_id"] is None


def test_patching_country_and_tax_id_together_is_accepted(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    expense_id = _create(client, headers, entity_id, provider_country="DE", provider_tax_id="DE123456789").json()["id"]

    response = _patch(client, headers, entity_id, expense_id, provider_country="FR", provider_tax_id="FR12345678901")

    assert response.status_code == 200
    assert response.json()["provider_country"] == "FR"
