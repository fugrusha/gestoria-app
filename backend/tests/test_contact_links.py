import pytest

from tests.helpers import auth_headers, create_entity

INCOME = {"invoice_number": "2026-001", "issue_date": "2026-02-01", "client_name": "Acme GmbH", "base_amount": "1000.00"}
EXPENSE = {
    "category": "software_y_suscripciones",
    "provider_name": "Cloud Inc",
    "expense_date": "2026-02-10",
    "base_amount": "100.00",
}
SAMPLES = {"incomes": INCOME, "expenses": EXPENSE}


def _entries(entity_id, kind, suffix=""):
    return f"/api/v1/entities/{entity_id}/{kind}{suffix}"


def _contact(client, headers, entity_id, **fields):
    response = client.post(_entries(entity_id, "contacts"), json={"name": "Acme GmbH", **fields}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["id"]


@pytest.fixture
def setup(client):
    headers = auth_headers(client)
    return client, headers, create_entity(client, headers)


# --- the link itself ----------------------------------------------------------------------------


@pytest.mark.parametrize("kind", SAMPLES)
def test_link_is_stored_and_returned(setup, kind):
    client, headers, entity_id = setup
    contact_id = _contact(client, headers, entity_id)

    created = client.post(_entries(entity_id, kind), json={**SAMPLES[kind], "contact_id": contact_id}, headers=headers)

    assert created.status_code == 201
    assert created.json()["contact_id"] == contact_id
    read = client.get(_entries(entity_id, kind, f"/{created.json()['id']}"), headers=headers)
    assert read.json()["contact_id"] == contact_id


@pytest.mark.parametrize("kind", SAMPLES)
def test_link_is_optional(setup, kind):
    client, headers, entity_id = setup

    created = client.post(_entries(entity_id, kind), json=SAMPLES[kind], headers=headers)

    assert created.status_code == 201
    assert created.json()["contact_id"] is None


@pytest.mark.parametrize("kind", SAMPLES)
def test_patch_with_null_clears_the_link_and_nothing_else(setup, kind):
    client, headers, entity_id = setup
    contact_id = _contact(client, headers, entity_id)
    created = client.post(_entries(entity_id, kind), json={**SAMPLES[kind], "contact_id": contact_id}, headers=headers).json()

    response = client.patch(_entries(entity_id, kind, f"/{created['id']}"), json={"contact_id": None}, headers=headers)

    assert response.status_code == 200
    assert response.json() == {**created, "contact_id": None}


@pytest.mark.parametrize("kind", SAMPLES)
def test_patch_can_change_the_link_to_another_contact_of_the_entity(setup, kind):
    client, headers, entity_id = setup
    first = _contact(client, headers, entity_id, name="Primero")
    second = _contact(client, headers, entity_id, name="Segundo")
    created = client.post(_entries(entity_id, kind), json={**SAMPLES[kind], "contact_id": first}, headers=headers).json()

    response = client.patch(_entries(entity_id, kind, f"/{created['id']}"), json={"contact_id": second}, headers=headers)

    assert response.json()["contact_id"] == second


@pytest.mark.parametrize("kind", SAMPLES)
def test_patch_without_contact_id_keeps_the_link(setup, kind):
    client, headers, entity_id = setup
    contact_id = _contact(client, headers, entity_id)
    created = client.post(_entries(entity_id, kind), json={**SAMPLES[kind], "contact_id": contact_id}, headers=headers).json()

    response = client.patch(_entries(entity_id, kind, f"/{created['id']}"), json={"base_amount": "2000.00"}, headers=headers)

    assert response.json()["contact_id"] == contact_id


# --- the link must point inside the entity ------------------------------------------------------


@pytest.mark.parametrize("kind", SAMPLES)
def test_contact_of_another_entity_of_the_same_user_is_rejected(setup, kind):
    client, headers, entity_id = setup
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    foreign_contact = _contact(client, headers, other_entity_id)
    own = client.post(_entries(entity_id, kind), json=SAMPLES[kind], headers=headers).json()

    on_create = client.post(
        _entries(entity_id, kind), json={**SAMPLES[kind], "contact_id": foreign_contact}, headers=headers
    )
    on_patch = client.patch(
        _entries(entity_id, kind, f"/{own['id']}"), json={"contact_id": foreign_contact}, headers=headers
    )

    assert on_create.status_code == 422
    assert on_patch.status_code == 422
    entries = client.get(_entries(entity_id, kind), headers=headers).json()
    assert [entry["id"] for entry in entries] == [own["id"]]
    assert entries[0]["contact_id"] is None


@pytest.mark.parametrize("kind", SAMPLES)
def test_contact_of_another_user_is_rejected(setup, kind):
    client, headers, entity_id = setup
    intruder = auth_headers(client, email="other@example.com")
    foreign_contact = _contact(client, intruder, create_entity(client, intruder))

    response = client.post(
        _entries(entity_id, kind), json={**SAMPLES[kind], "contact_id": foreign_contact}, headers=headers
    )

    assert response.status_code == 422


@pytest.mark.parametrize("kind", SAMPLES)
def test_unknown_contact_is_rejected(setup, kind):
    client, headers, entity_id = setup
    unknown = "00000000-0000-4000-8000-000000000000"
    own = client.post(_entries(entity_id, kind), json=SAMPLES[kind], headers=headers).json()

    on_create = client.post(_entries(entity_id, kind), json={**SAMPLES[kind], "contact_id": unknown}, headers=headers)
    on_patch = client.patch(_entries(entity_id, kind, f"/{own['id']}"), json={"contact_id": unknown}, headers=headers)

    assert on_create.status_code == 422
    assert on_patch.status_code == 422
    assert len(client.get(_entries(entity_id, kind), headers=headers).json()) == 1


def test_existing_entries_still_read_with_a_null_link(setup):
    client, headers, entity_id = setup
    income = client.post(_entries(entity_id, "incomes"), json=INCOME, headers=headers).json()

    read = client.get(_entries(entity_id, "incomes", f"/{income['id']}"), headers=headers).json()

    assert read["contact_id"] is None
    assert read["iva_amount"] == "210.00"
    assert read["total_amount"] == "1060.00"


# --- a linked entry keeps its own values --------------------------------------------------------


def _income_to_germany(client, headers, entity_id, contact_id):
    payload = {
        **INCOME,
        "contact_id": contact_id,
        "client_country": "DE",
        "client_tax_id": "DE123456789",
        "operation_type": "non_subject",
    }
    response = client.post(_entries(entity_id, "incomes"), json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def _modelo_349(client, headers, entity_id):
    response = client.get(
        _entries(entity_id, "reports/modelo-349"), params={"year": 2026, "quarter": 1}, headers=headers
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_renaming_the_contact_leaves_the_income_unchanged(setup):
    client, headers, entity_id = setup
    contact_id = _contact(client, headers, entity_id)
    income = _income_to_germany(client, headers, entity_id, contact_id)

    client.patch(_entries(entity_id, "contacts", f"/{contact_id}"), json={"name": "Acme Holding"}, headers=headers)

    read = client.get(_entries(entity_id, "incomes", f"/{income['id']}"), headers=headers).json()
    assert read == income
    assert read["client_name"] == "Acme GmbH"


def test_changing_the_contact_tax_id_leaves_modelo_349_unchanged(setup):
    client, headers, entity_id = setup
    contact_id = _contact(client, headers, entity_id, country="DE", tax_id="DE123456789")
    _income_to_germany(client, headers, entity_id, contact_id)
    before = _modelo_349(client, headers, entity_id)

    response = client.patch(
        _entries(entity_id, "contacts", f"/{contact_id}"), json={"tax_id": "DE999999999"}, headers=headers
    )

    assert response.status_code == 200
    assert _modelo_349(client, headers, entity_id) == before
    assert before["operadores"][0]["vat_number"] == "DE123456789"


def test_the_income_is_judged_on_its_own_country_and_tax_id_not_the_contacts(setup):
    client, headers, entity_id = setup
    german = _contact(client, headers, entity_id, country="DE", tax_id="DE123456789")

    own_values_differ = client.post(
        _entries(entity_id, "incomes"),
        json={**INCOME, "contact_id": german, "client_country": "FR", "client_tax_id": "FR12345678901"},
        headers=headers,
    )
    own_values_mismatch = client.post(
        _entries(entity_id, "incomes"),
        json={**INCOME, "contact_id": german, "client_country": "FR", "client_tax_id": "DE123456789"},
        headers=headers,
    )

    assert own_values_differ.status_code == 201
    assert own_values_mismatch.status_code == 422
