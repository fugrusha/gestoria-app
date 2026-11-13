import pytest

from tests.helpers import auth_headers, create_entity

INCOME = {"invoice_number": "2026-001", "issue_date": "2026-02-01", "client_name": "Acme", "base_amount": "1000.00"}
EXPENSE = {
    "category": "software_y_suscripciones",
    "provider_name": "Cloud Inc",
    "expense_date": "2026-02-10",
    "base_amount": "100.00",
}


@pytest.mark.parametrize(("kind", "payload"), [("incomes", INCOME), ("expenses", EXPENSE)])
def test_operation_type_defaults_to_taxable(client, kind, payload):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    created = client.post(f"/api/v1/entities/{entity_id}/{kind}", json=payload, headers=headers).json()

    assert created["operation_type"] == "taxable"
    assert created["iva_amount"] == ("210.00" if kind == "incomes" else "21.00")


@pytest.mark.parametrize(("kind", "payload"), [("incomes", INCOME), ("expenses", EXPENSE)])
@pytest.mark.parametrize("operation_type", ["exempt", "non_subject", "reverse_charge"])
def test_non_taxable_operations_carry_no_iva(client, kind, payload, operation_type):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    created = client.post(
        f"/api/v1/entities/{entity_id}/{kind}",
        json={**payload, "operation_type": operation_type, "iva_rate": "21.00"},
        headers=headers,
    ).json()

    assert created["operation_type"] == operation_type
    assert created["iva_amount"] == "0.00"


@pytest.mark.parametrize(("kind", "payload"), [("incomes", INCOME), ("expenses", EXPENSE)])
def test_zero_rate_taxable_stays_distinct_from_exempt(client, kind, payload):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    zero_rate = client.post(
        f"/api/v1/entities/{entity_id}/{kind}", json={**payload, "iva_rate": "0.00"}, headers=headers
    ).json()
    # An income's number is unique within its entity.
    second = {"invoice_number": "2026-002"} if kind == "incomes" else {}
    exempt = client.post(
        f"/api/v1/entities/{entity_id}/{kind}", json={**payload, **second, "operation_type": "exempt"}, headers=headers
    ).json()

    assert zero_rate["operation_type"] == "taxable"
    assert exempt["operation_type"] == "exempt"
    assert zero_rate["iva_amount"] == exempt["iva_amount"] == "0.00"


def test_operation_type_can_be_patched(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    created = client.post(f"/api/v1/entities/{entity_id}/incomes", json=INCOME, headers=headers).json()

    patched = client.patch(
        f"/api/v1/entities/{entity_id}/incomes/{created['id']}",
        json={"operation_type": "exempt"},
        headers=headers,
    ).json()

    assert patched["operation_type"] == "exempt"
    assert patched["iva_amount"] == "0.00"


def test_unknown_operation_type_is_rejected(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = client.post(
        f"/api/v1/entities/{entity_id}/incomes", json={**INCOME, "operation_type": "bogus"}, headers=headers
    )

    assert response.status_code == 422
