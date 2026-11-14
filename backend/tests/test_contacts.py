import pytest

from tests.helpers import auth_headers, create_entity

CONTACT = {"name": "Acme GmbH"}
INCOME = {"invoice_number": "2026-001", "issue_date": "2026-02-01", "client_name": "Acme GmbH", "base_amount": "1000.00"}
EXPENSE = {
    "category": "6297",
    "provider_name": "Cloud Inc",
    "expense_date": "2026-02-10",
    "base_amount": "100.00",
}


def _url(entity_id, suffix=""):
    return f"/api/v1/entities/{entity_id}/contacts{suffix}"


def _setup(client):
    headers = auth_headers(client)
    return headers, create_entity(client, headers)


def _create(client, headers, entity_id, **fields):
    response = client.post(_url(entity_id), json={**CONTACT, **fields}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def test_create_with_name_only_has_no_tax_id_country_or_defaults(client):
    headers, entity_id = _setup(client)

    body = _create(client, headers, entity_id)

    assert body["entity_id"] == entity_id
    assert body["name"] == "Acme GmbH"
    for field in (
        "tax_id",
        "country",
        "default_iva_rate",
        "default_operation_type",
        "default_irpf_rate",
        "default_description",
        "default_category",
        "default_income_category",
        "default_deductible_percentage",
    ):
        assert body[field] is None


@pytest.mark.parametrize("payload", [{}, {"name": ""}, {"name": "   "}])
def test_create_without_a_name_is_rejected(client, payload):
    headers, entity_id = _setup(client)

    response = client.post(_url(entity_id), json=payload, headers=headers)

    assert response.status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_list_orders_by_name_and_scopes_to_entity(client):
    headers, entity_id = _setup(client)
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    _create(client, headers, entity_id, name="Zeta")
    _create(client, headers, entity_id, name="Alfa")
    _create(client, headers, other_entity_id, name="Ajena")

    response = client.get(_url(entity_id), headers=headers)

    assert [contact["name"] for contact in response.json()] == ["Alfa", "Zeta"]


def test_read_single_contact(client):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id)["id"]

    response = client.get(_url(entity_id, f"/{contact_id}"), headers=headers)

    assert response.status_code == 200
    assert response.json()["id"] == contact_id


def test_patch_changes_only_the_given_field(client):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id, tax_id="B123", default_iva_rate="10")["id"]

    response = client.patch(_url(entity_id, f"/{contact_id}"), json={"name": "Nuevo"}, headers=headers)

    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "Nuevo"
    assert body["tax_id"] == "B123"
    assert body["default_iva_rate"] == "10.00"


def test_patch_with_null_clears_optional_fields(client):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id, tax_id="B123", default_iva_rate="10", default_category="625")["id"]

    response = client.patch(
        _url(entity_id, f"/{contact_id}"),
        json={"tax_id": None, "default_iva_rate": None, "default_category": None},
        headers=headers,
    )

    body = response.json()
    assert body["tax_id"] is None
    assert body["default_iva_rate"] is None
    assert body["default_category"] is None


def test_patch_cannot_clear_the_name(client):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id)["id"]

    for name in (None, ""):
        response = client.patch(_url(entity_id, f"/{contact_id}"), json={"name": name}, headers=headers)
        assert response.status_code == 422

    assert client.get(_url(entity_id, f"/{contact_id}"), headers=headers).json()["name"] == "Acme GmbH"


def test_delete_unlinked_contact(client):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id)["id"]

    assert client.delete(_url(entity_id, f"/{contact_id}"), headers=headers).status_code == 204

    assert client.get(_url(entity_id), headers=headers).json() == []
    assert client.get(_url(entity_id, f"/{contact_id}"), headers=headers).status_code == 404


# --- defaults -----------------------------------------------------------------------------------


def test_defaults_are_stored_as_given(client):
    headers, entity_id = _setup(client)

    body = _create(
        client,
        headers,
        entity_id,
        default_iva_rate="0",
        default_operation_type="non_subject",
        default_irpf_rate="0",
        default_description="Servicios de consultoría",
        default_category="623",
        default_deductible_percentage="50",
    )

    assert body["default_iva_rate"] == "0.00"
    assert body["default_operation_type"] == "non_subject"
    assert body["default_irpf_rate"] == "0.00"
    assert body["default_description"] == "Servicios de consultoría"
    assert body["default_category"] == "623"
    assert body["default_deductible_percentage"] == "50.00"


def test_both_account_defaults_are_stored_and_can_be_patched(client):
    headers, entity_id = _setup(client)

    body = _create(client, headers, entity_id, default_category="623", default_income_category="705")
    patched = client.patch(
        _url(entity_id, f"/{body['id']}"), json={"default_income_category": "7098"}, headers=headers
    ).json()

    assert (body["default_category"], body["default_income_category"]) == ("623", "705")
    assert (patched["default_category"], patched["default_income_category"]) == ("623", "7098")


def test_account_defaults_are_cleared_with_null(client):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id, default_category="623", default_income_category="705")["id"]

    body = client.patch(
        _url(entity_id, f"/{contact_id}"),
        json={"default_category": None, "default_income_category": None},
        headers=headers,
    ).json()

    assert body["default_category"] is None
    assert body["default_income_category"] is None


@pytest.mark.parametrize(
    "fields",
    [
        {"default_category": "not_a_category"},
        {"default_category": "software_y_suscripciones"},
        {"default_category": "705"},
        {"default_income_category": "623"},
        {"default_income_category": "ingresos"},
        {"default_operation_type": "sometimes"},
        {"default_iva_rate": "-1"},
        {"default_iva_rate": "100.01"},
        {"default_irpf_rate": "101"},
        {"default_deductible_percentage": "-0.01"},
    ],
)
def test_invalid_defaults_are_rejected_on_create_and_patch(client, fields):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id)["id"]

    assert client.post(_url(entity_id), json={**CONTACT, **fields}, headers=headers).status_code == 422
    assert client.patch(_url(entity_id, f"/{contact_id}"), json=fields, headers=headers).status_code == 422

    assert len(client.get(_url(entity_id), headers=headers).json()) == 1


@pytest.mark.parametrize("fields", [{"default_iva_rate": "0"}, {"default_iva_rate": "100"}])
def test_percentage_bounds_are_inclusive(client, fields):
    headers, entity_id = _setup(client)

    assert client.post(_url(entity_id), json={**CONTACT, **fields}, headers=headers).status_code == 201


# --- country and VAT prefix ---------------------------------------------------------------------


def test_country_is_stored(client):
    headers, entity_id = _setup(client)

    assert _create(client, headers, entity_id, country="DE")["country"] == "DE"


@pytest.mark.parametrize("country", ["de", "DEU", "1A", "D"])
def test_malformed_country_is_rejected(client, country):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id)["id"]

    assert client.post(_url(entity_id), json={**CONTACT, "country": country}, headers=headers).status_code == 422
    assert client.patch(_url(entity_id, f"/{contact_id}"), json={"country": country}, headers=headers).status_code == 422


def test_matching_prefix_is_accepted(client):
    headers, entity_id = _setup(client)

    assert _create(client, headers, entity_id, country="FR", tax_id="FR12345678901")["tax_id"] == "FR12345678901"


def test_greek_contacts_use_the_el_prefix(client):
    headers, entity_id = _setup(client)

    assert _create(client, headers, entity_id, country="GR", tax_id="EL123456789")["country"] == "GR"
    response = client.post(_url(entity_id), json={**CONTACT, "country": "GR", "tax_id": "GR123456789"}, headers=headers)
    assert response.status_code == 422


def test_mismatching_prefix_is_rejected(client):
    headers, entity_id = _setup(client)

    response = client.post(_url(entity_id), json={**CONTACT, "country": "DE", "tax_id": "FR12345678901"}, headers=headers)

    assert response.status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_tax_id_without_a_prefix_is_kept_as_given(client):
    headers, entity_id = _setup(client)

    assert _create(client, headers, entity_id, country="DE", tax_id="123456789")["tax_id"] == "123456789"


def test_missing_tax_id_is_allowed(client):
    headers, entity_id = _setup(client)

    assert _create(client, headers, entity_id, country="DE")["tax_id"] is None


@pytest.mark.parametrize("country", ["US", "ES"])
def test_other_countries_are_not_checked(client, country):
    headers, entity_id = _setup(client)

    assert _create(client, headers, entity_id, country=country, tax_id="FR12345678901")["country"] == country


def test_patch_prefix_is_judged_against_stored_values(client):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id, country="DE", tax_id="DE123456789")["id"]

    response = client.patch(_url(entity_id, f"/{contact_id}"), json={"country": "FR"}, headers=headers)

    assert response.status_code == 422
    stored = client.get(_url(entity_id, f"/{contact_id}"), headers=headers).json()
    assert stored["country"] == "DE"
    assert stored["tax_id"] == "DE123456789"


# --- usage counts -------------------------------------------------------------------------------


def _link_income(client, headers, entity_id, contact_id, **fields):
    response = client.post(
        f"/api/v1/entities/{entity_id}/incomes", json={**INCOME, "contact_id": contact_id, **fields}, headers=headers
    )
    assert response.status_code == 201, response.text
    return response.json()


def _link_expense(client, headers, entity_id, contact_id, **fields):
    response = client.post(
        f"/api/v1/entities/{entity_id}/expenses", json={**EXPENSE, "contact_id": contact_id, **fields}, headers=headers
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_counts_of_linked_entries(client):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id)["id"]
    other_id = _create(client, headers, entity_id, name="Otro")["id"]
    for number in ("A", "B", "C"):
        _link_income(client, headers, entity_id, contact_id, invoice_number=number)
    _link_expense(client, headers, entity_id, contact_id)
    _link_expense(client, headers, entity_id, contact_id)
    _link_expense(client, headers, entity_id, other_id)

    contact = client.get(_url(entity_id, f"/{contact_id}"), headers=headers).json()
    listed = {item["id"]: item for item in client.get(_url(entity_id), headers=headers).json()}

    assert (contact["income_count"], contact["expense_count"]) == (3, 2)
    assert (listed[contact_id]["income_count"], listed[contact_id]["expense_count"]) == (3, 2)
    assert (listed[other_id]["income_count"], listed[other_id]["expense_count"]) == (0, 1)


def test_unlinked_contact_has_zero_counts(client):
    headers, entity_id = _setup(client)

    body = _create(client, headers, entity_id)

    assert (body["income_count"], body["expense_count"]) == (0, 0)


def test_entries_with_a_matching_name_but_no_link_are_not_counted(client):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id, name="Acme GmbH")["id"]
    client.post(f"/api/v1/entities/{entity_id}/incomes", json=INCOME, headers=headers)

    contact = client.get(_url(entity_id, f"/{contact_id}"), headers=headers).json()

    assert contact["income_count"] == 0


def test_counts_follow_a_link_that_is_cleared(client):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id)["id"]
    income = _link_income(client, headers, entity_id, contact_id)

    client.patch(f"/api/v1/entities/{entity_id}/incomes/{income['id']}", json={"contact_id": None}, headers=headers)

    assert client.get(_url(entity_id, f"/{contact_id}"), headers=headers).json()["income_count"] == 0


# --- delete keeps linked entries ----------------------------------------------------------------


def test_deleting_a_linked_contact_keeps_the_entries_with_their_values(client):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id)["id"]
    income = _link_income(client, headers, entity_id, contact_id, client_tax_id="DE123456789", client_country="DE")
    expense = _link_expense(client, headers, entity_id, contact_id, provider_tax_id="B123")

    assert client.delete(_url(entity_id, f"/{contact_id}"), headers=headers).status_code == 204

    income_after = client.get(f"/api/v1/entities/{entity_id}/incomes/{income['id']}", headers=headers).json()
    expense_after = client.get(f"/api/v1/entities/{entity_id}/expenses/{expense['id']}", headers=headers).json()
    assert income_after == {**income, "contact_id": None}
    assert expense_after == {**expense, "contact_id": None}


def test_deleting_a_contact_leaves_report_totals_unchanged(client):
    headers, entity_id = _setup(client)
    contact_id = _create(client, headers, entity_id)["id"]
    _link_income(client, headers, entity_id, contact_id)
    _link_expense(client, headers, entity_id, contact_id)
    reports = f"/api/v1/entities/{entity_id}/reports"
    params = {"year": 2026, "quarter": 1}
    before = [client.get(f"{reports}/{name}", params=params, headers=headers).json() for name in ("modelo-130", "modelo-303")]

    client.delete(_url(entity_id, f"/{contact_id}"), headers=headers)

    after = [client.get(f"{reports}/{name}", params=params, headers=headers).json() for name in ("modelo-130", "modelo-303")]
    assert after == before


def test_deleting_a_contact_leaves_other_contacts_and_entities_alone(client):
    headers, entity_id = _setup(client)
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    deleted_id = _create(client, headers, entity_id, name="Borrado")["id"]
    kept_id = _create(client, headers, entity_id, name="Conservado")["id"]
    other_contact_id = _create(client, headers, other_entity_id, name="Ajeno")["id"]
    kept_income = _link_income(client, headers, entity_id, kept_id)
    other_income = _link_income(client, headers, other_entity_id, other_contact_id)

    client.delete(_url(entity_id, f"/{deleted_id}"), headers=headers)

    assert client.get(f"/api/v1/entities/{entity_id}/incomes/{kept_income['id']}", headers=headers).json() == kept_income
    assert (
        client.get(f"/api/v1/entities/{other_entity_id}/incomes/{other_income['id']}", headers=headers).json()
        == other_income
    )
    assert [c["id"] for c in client.get(_url(entity_id), headers=headers).json()] == [kept_id]


# --- address (contacts: a contact can carry an address) ---


def test_address_is_stored_trimmed_with_its_line_breaks(client):
    headers, entity_id = _setup(client)

    body = _create(client, headers, entity_id, address="  Calle Mayor 1\n28001 Madrid  ")

    assert body["address"] == "Calle Mayor 1\n28001 Madrid"
    stored = client.get(_url(entity_id, f"/{body['id']}"), headers=headers).json()
    assert stored["address"] == "Calle Mayor 1\n28001 Madrid"


def test_created_without_an_address_it_is_empty(client):
    headers, entity_id = _setup(client)

    assert _create(client, headers, entity_id)["address"] is None


def test_a_blank_address_is_stored_as_empty(client):
    headers, entity_id = _setup(client)

    assert _create(client, headers, entity_id, address="  \n ")["address"] is None


def test_address_is_cleared_with_null_and_nothing_else_changes(client):
    headers, entity_id = _setup(client)
    contact = _create(client, headers, entity_id, address="Calle Mayor 1", country="DE", tax_id="DE123456789")

    response = client.patch(_url(entity_id, f"/{contact['id']}"), json={"address": None}, headers=headers)

    assert response.status_code == 200
    body = response.json()
    assert body["address"] is None
    assert (body["name"], body["country"], body["tax_id"]) == ("Acme GmbH", "DE", "DE123456789")


def test_changing_the_address_leaves_linked_incomes_alone(client):
    headers, entity_id = _setup(client)
    contact = _create(client, headers, entity_id, address="Old street 1")
    income = client.post(
        f"/api/v1/entities/{entity_id}/incomes",
        json={**INCOME, "contact_id": contact["id"], "client_address": "Old street 1"},
        headers=headers,
    ).json()

    client.patch(_url(entity_id, f"/{contact['id']}"), json={"address": "New street 2"}, headers=headers)

    stored = client.get(f"/api/v1/entities/{entity_id}/incomes/{income['id']}", headers=headers).json()
    assert stored["client_address"] == "Old street 1"
    assert stored["contact_id"] == contact["id"]
