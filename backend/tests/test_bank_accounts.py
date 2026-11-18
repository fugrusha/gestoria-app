import uuid

import pytest

from app.models.bank_account import BankAccount
from tests.conftest import TestingSessionLocal
from tests.helpers import auth_headers, create_entity

ES = "ES9121000418450200051332"
DE = "DE89370400440532013000"
GB = "GB82WEST12345698765432"
FR = "FR1420041010050500013M02606"


def _url(entity_id, suffix=""):
    return f"/api/v1/entities/{entity_id}/bank-accounts{suffix}"


def _setup(client):
    headers = auth_headers(client)
    return headers, create_entity(client, headers)


def _create(client, headers, entity_id, **fields):
    response = client.post(_url(entity_id), json={"iban": ES, **fields}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def _insert_legacy(entity_id, iban="ES0000000000000000000000", label=None):
    """A row as the migration leaves it: the old free-text IBAN, checksum not checked."""
    with TestingSessionLocal() as session:
        account = BankAccount(entity_id=uuid.UUID(entity_id), iban=iban, label=label)
        session.add(account)
        session.commit()
        return str(account.id)


# --- scope ---


def test_owner_manages_accounts_of_the_entity(client):
    headers, entity_id = _setup(client)

    created = _create(client, headers, entity_id)

    assert created["entity_id"] == entity_id
    assert client.get(_url(entity_id), headers=headers).json() == [created]
    assert client.get(_url(entity_id, f"/{created['id']}"), headers=headers).json() == created


def test_another_users_entity_is_a_404(client):
    headers, entity_id = _setup(client)
    other = auth_headers(client, email="other@example.com")
    account = _create(client, headers, entity_id)

    assert client.get(_url(entity_id), headers=other).status_code == 404
    assert client.post(_url(entity_id), json={"iban": DE}, headers=other).status_code == 404
    assert client.get(_url(entity_id, f"/{account['id']}"), headers=other).status_code == 404
    assert client.patch(_url(entity_id, f"/{account['id']}"), json={"label": "x"}, headers=other).status_code == 404
    assert client.delete(_url(entity_id, f"/{account['id']}"), headers=other).status_code == 404


def test_unauthenticated_requests_are_rejected(client):
    _, entity_id = _setup(client)

    assert client.get(_url(entity_id)).status_code == 401
    assert client.post(_url(entity_id), json={"iban": ES}).status_code == 401


def test_account_of_another_owned_entity_is_a_404_through_the_wrong_path(client):
    headers, entity_id = _setup(client)
    other_entity = create_entity(client, headers, name="Otra", nif="87654321X")
    account = _create(client, headers, entity_id)
    wrong = _url(other_entity, f"/{account['id']}")

    assert client.get(wrong, headers=headers).status_code == 404
    assert client.patch(wrong, json={"label": "x"}, headers=headers).status_code == 404
    assert client.delete(wrong, headers=headers).status_code == 404
    assert client.get(_url(entity_id, f"/{account['id']}"), headers=headers).status_code == 200


def test_each_entity_lists_only_its_own_accounts(client):
    headers, entity_id = _setup(client)
    other_entity = create_entity(client, headers, name="Otra", nif="87654321X")
    _create(client, headers, entity_id)
    other = _create(client, headers, other_entity, iban=DE)

    assert [a["id"] for a in client.get(_url(other_entity), headers=headers).json()] == [other["id"]]


# --- lifecycle ---


def test_create_with_an_iban_only_has_no_label(client):
    headers, entity_id = _setup(client)

    assert _create(client, headers, entity_id)["label"] is None


def test_create_with_a_label_stores_it_trimmed(client):
    headers, entity_id = _setup(client)

    assert _create(client, headers, entity_id, label=" Cuenta de impuestos ")["label"] == "Cuenta de impuestos"


@pytest.mark.parametrize("payload", [{}, {"iban": ""}, {"iban": "   "}, {"iban": None}])
def test_create_without_an_iban_is_rejected(client, payload):
    headers, entity_id = _setup(client)

    assert client.post(_url(entity_id), json=payload, headers=headers).status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_a_blank_label_is_stored_as_null(client):
    headers, entity_id = _setup(client)

    account = _create(client, headers, entity_id, label="   ")
    assert account["label"] is None

    patched = client.patch(_url(entity_id, f"/{account['id']}"), json={"label": "  "}, headers=headers)
    assert patched.status_code == 200
    assert patched.json()["label"] is None


def test_label_of_more_than_100_characters_is_rejected(client):
    headers, entity_id = _setup(client)
    account = _create(client, headers, entity_id, label="x" * 100)

    created = client.post(_url(entity_id), json={"iban": DE, "label": "x" * 101}, headers=headers)
    patched = client.patch(_url(entity_id, f"/{account['id']}"), json={"label": "x" * 101}, headers=headers)

    assert created.status_code == 422
    assert patched.status_code == 422
    assert len(client.get(_url(entity_id), headers=headers).json()) == 1


def test_partial_update_changes_only_the_label(client):
    headers, entity_id = _setup(client)
    account = _create(client, headers, entity_id)

    response = client.patch(_url(entity_id, f"/{account['id']}"), json={"label": "Ahorro"}, headers=headers)

    assert response.status_code == 200
    assert response.json() == {**account, "label": "Ahorro"}


def test_label_cleared_with_null_keeps_the_iban(client):
    headers, entity_id = _setup(client)
    account = _create(client, headers, entity_id, label="Ahorro")

    response = client.patch(_url(entity_id, f"/{account['id']}"), json={"label": None}, headers=headers)

    assert response.json()["label"] is None
    assert response.json()["iban"] == ES


def test_null_iban_is_rejected_and_nothing_changes(client):
    headers, entity_id = _setup(client)
    account = _create(client, headers, entity_id)

    response = client.patch(_url(entity_id, f"/{account['id']}"), json={"iban": None}, headers=headers)

    assert response.status_code == 422
    assert client.get(_url(entity_id, f"/{account['id']}"), headers=headers).json()["iban"] == ES


def test_listing_orders_by_label_then_unlabelled_by_iban(client):
    headers, entity_id = _setup(client)
    _create(client, headers, entity_id, iban=GB)
    _create(client, headers, entity_id, iban=ES, label="beta")
    _create(client, headers, entity_id, iban=FR)
    _create(client, headers, entity_id, iban=DE, label="Alfa")

    listed = client.get(_url(entity_id), headers=headers).json()

    assert [(a["label"], a["iban"]) for a in listed] == [("Alfa", DE), ("beta", ES), (None, FR), (None, GB)]


def test_delete_removes_the_account(client):
    headers, entity_id = _setup(client)
    account = _create(client, headers, entity_id)

    assert client.delete(_url(entity_id, f"/{account['id']}"), headers=headers).status_code == 204
    assert client.get(_url(entity_id), headers=headers).json() == []
    assert client.get(_url(entity_id, f"/{account['id']}"), headers=headers).status_code == 404


def test_deleting_an_account_leaves_an_income_payment_iban_alone(client):
    headers, entity_id = _setup(client)
    account = _create(client, headers, entity_id)
    income = client.post(
        f"/api/v1/entities/{entity_id}/incomes",
        json={
            "invoice_number": "260001",
            "issue_date": "2026-02-01",
            "client_name": "Acme",
            "base_amount": "100.00",
            "payment_iban": ES,
        },
        headers=headers,
    ).json()

    client.delete(_url(entity_id, f"/{account['id']}"), headers=headers)

    reread = client.get(f"/api/v1/entities/{entity_id}/incomes/{income['id']}", headers=headers).json()
    assert reread["payment_iban"] == ES


# --- the IBAN ---


def test_iban_is_stored_normalised(client):
    headers, entity_id = _setup(client)

    assert _create(client, headers, entity_id, iban="es91 2100 0418 4502 0005 1332")["iban"] == ES


def test_wrong_checksum_is_rejected(client):
    headers, entity_id = _setup(client)

    response = client.post(_url(entity_id), json={"iban": "ES9221000418450200051332"}, headers=headers)

    assert response.status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


@pytest.mark.parametrize(
    "iban", ["ES91-2100-0418-4502-0005-1332", "2100041845020005133200", "9121000418450200051332", "ES91" + "1" * 31]
)
def test_wrong_shape_is_rejected(client, iban):
    headers, entity_id = _setup(client)

    assert client.post(_url(entity_id), json={"iban": iban}, headers=headers).status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_changing_the_iban_to_an_invalid_one_is_rejected(client):
    headers, entity_id = _setup(client)
    account = _create(client, headers, entity_id)

    response = client.patch(_url(entity_id, f"/{account['id']}"), json={"iban": "ES9221000418450200051332"}, headers=headers)

    assert response.status_code == 422
    assert client.get(_url(entity_id, f"/{account['id']}"), headers=headers).json()["iban"] == ES


def test_changing_the_iban_to_another_valid_one_works(client):
    headers, entity_id = _setup(client)
    account = _create(client, headers, entity_id)

    response = client.patch(_url(entity_id, f"/{account['id']}"), json={"iban": "de89 3704 0044 0532 0130 00"}, headers=headers)

    assert response.status_code == 200
    assert response.json()["iban"] == DE


def test_a_legacy_invalid_iban_survives_a_label_only_patch_or_the_same_iban(client):
    headers, entity_id = _setup(client)
    legacy = "ES0000000000000000000000"
    account_id = _insert_legacy(entity_id, iban=legacy)

    label_only = client.patch(_url(entity_id, f"/{account_id}"), json={"label": "Antigua"}, headers=headers)
    same_iban = client.patch(
        _url(entity_id, f"/{account_id}"), json={"iban": "es00 0000 0000 0000 0000 0000", "label": "Otra"}, headers=headers
    )

    assert label_only.status_code == 200
    assert same_iban.status_code == 200
    assert same_iban.json()["iban"] == legacy
    assert same_iban.json()["label"] == "Otra"


def test_a_legacy_invalid_iban_cannot_become_another_invalid_one(client):
    headers, entity_id = _setup(client)
    account_id = _insert_legacy(entity_id)

    response = client.patch(_url(entity_id, f"/{account_id}"), json={"iban": "ES1111111111111111111111"}, headers=headers)

    assert response.status_code == 422
    assert client.get(_url(entity_id, f"/{account_id}"), headers=headers).json()["iban"] == "ES0000000000000000000000"


# --- uniqueness ---


@pytest.mark.parametrize("duplicate", [ES, "es91 2100 0418 4502 0005 1332", " ES91 2100 0418 4502 0005 1332 "])
def test_duplicate_iban_on_create_is_a_409(client, duplicate):
    headers, entity_id = _setup(client)
    _create(client, headers, entity_id)

    response = client.post(_url(entity_id), json={"iban": duplicate}, headers=headers)

    assert response.status_code == 409
    assert len(client.get(_url(entity_id), headers=headers).json()) == 1


def test_duplicate_iban_on_update_is_a_409(client):
    headers, entity_id = _setup(client)
    _create(client, headers, entity_id)
    other = _create(client, headers, entity_id, iban=DE)

    response = client.patch(_url(entity_id, f"/{other['id']}"), json={"iban": "es91 2100 0418 4502 0005 1332"}, headers=headers)

    assert response.status_code == 409
    assert client.get(_url(entity_id, f"/{other['id']}"), headers=headers).json()["iban"] == DE


def test_an_account_may_keep_its_own_iban(client):
    headers, entity_id = _setup(client)
    account = _create(client, headers, entity_id)

    with_same_iban = client.patch(_url(entity_id, f"/{account['id']}"), json={"iban": ES, "label": "A"}, headers=headers)
    label_only = client.patch(_url(entity_id, f"/{account['id']}"), json={"label": "B"}, headers=headers)

    assert with_same_iban.status_code == 200
    assert label_only.status_code == 200


def test_the_same_iban_in_another_entity_is_allowed(client):
    headers, entity_id = _setup(client)
    other_entity = create_entity(client, headers, name="Otra", nif="87654321X")
    other_user = auth_headers(client, email="other@example.com")
    third_entity = create_entity(client, other_user, name="Tercera", nif="11111111H")

    _create(client, headers, entity_id)
    _create(client, headers, other_entity)
    _create(client, other_user, third_entity)
