import pytest
from sqlalchemy import text

from app.core.categories import AMORTIZATION_CATEGORIES, ExpenseCategory, IncomeCategory
from tests.conftest import TestingSessionLocal
from tests.helpers import auth_headers, create_entity

# The accounts exactly as ContaSimple's picklists list them (openspec/specs/ledger-entries).
GASTO_ACCOUNTS = [
    "600", "602", "607",
    "621", "622", "623", "6231", "624", "625", "626", "627", "628", "629",
    "6291", "6292", "6293", "6294", "6295", "6297",
    "631",
    "640", "641", "642", "6421", "6422", "649",
    "660", "662", "663",
    "680", "681", "682",
]  # fmt: skip
INGRESO_ACCOUNTS = ["700", "705", "7098", "7099", "740", "746", "747", "752", "769"]

INCOME = {"invoice_number": "2026-001", "issue_date": "2026-02-01", "client_name": "Acme", "base_amount": "1000.00"}
EXPENSE = {"category": "623", "provider_name": "Cloud Inc", "expense_date": "2026-02-10", "base_amount": "100.00"}


def _incomes(entity_id, suffix=""):
    return f"/api/v1/entities/{entity_id}/incomes{suffix}"


def _expenses(entity_id, suffix=""):
    return f"/api/v1/entities/{entity_id}/expenses{suffix}"


def _setup(client):
    headers = auth_headers(client)
    return headers, create_entity(client, headers)


# --- the lists -------------------------------------------------------------------------------------


def test_gasto_accounts_are_exactly_the_32_of_the_picklist():
    assert [c.value for c in ExpenseCategory] == GASTO_ACCOUNTS
    assert len(GASTO_ACCOUNTS) == 32


def test_ingreso_accounts_are_exactly_the_9_of_the_picklist():
    assert [c.value for c in IncomeCategory] == INGRESO_ACCOUNTS
    assert len(INGRESO_ACCOUNTS) == 9


def test_amortization_set_is_exactly_the_gasto_accounts_of_group_68():
    assert {c.value for c in AMORTIZATION_CATEGORIES} == {c.value for c in ExpenseCategory if c.value.startswith("68")}
    assert {c.value for c in AMORTIZATION_CATEGORIES} == {"680", "681", "682"}


# --- gastos ------------------------------------------------------------------------------------------


@pytest.mark.parametrize("account", ["623", "6294", "682"])
def test_gasto_account_is_accepted_and_stored_as_the_number(client, account):
    headers, entity_id = _setup(client)

    response = client.post(_expenses(entity_id), json={**EXPENSE, "category": account}, headers=headers)

    assert response.status_code == 201
    assert response.json()["category"] == account
    with TestingSessionLocal() as session:
        assert session.execute(text("select category from expenses")).scalar_one() == account


@pytest.mark.parametrize(
    "category", ["material_oficina", "software_y_suscripciones", "amortizaciones", "alquiler", "6296", "705"]
)
def test_old_names_and_unknown_accounts_are_rejected(client, category):
    headers, entity_id = _setup(client)

    response = client.post(_expenses(entity_id), json={**EXPENSE, "category": category}, headers=headers)

    assert response.status_code == 422
    assert client.get(_expenses(entity_id), headers=headers).json() == []


# --- incomes -----------------------------------------------------------------------------------------


def test_income_without_a_category_is_stored_as_705(client):
    headers, entity_id = _setup(client)

    response = client.post(_incomes(entity_id), json=INCOME, headers=headers)

    assert response.status_code == 201
    assert response.json()["category"] == "705"
    with TestingSessionLocal() as session:
        assert session.execute(text("select category from incomes")).scalar_one() == "705"


@pytest.mark.parametrize("account", INGRESO_ACCOUNTS)
def test_income_account_is_stored_as_given(client, account):
    headers, entity_id = _setup(client)

    body = client.post(_incomes(entity_id), json={**INCOME, "category": account}, headers=headers).json()

    assert body["category"] == account
    assert client.get(_incomes(entity_id, f"/{body['id']}"), headers=headers).json()["category"] == account


@pytest.mark.parametrize("category", ["623", "6294", "9999", "servicios", ""])
def test_income_with_a_gasto_or_unknown_account_is_rejected(client, category):
    headers, entity_id = _setup(client)

    response = client.post(_incomes(entity_id), json={**INCOME, "category": category}, headers=headers)

    assert response.status_code == 422
    assert client.get(_incomes(entity_id), headers=headers).json() == []


def test_a_patch_changes_the_account_and_a_later_patch_without_one_keeps_it(client):
    headers, entity_id = _setup(client)
    income_id = client.post(_incomes(entity_id), json=INCOME, headers=headers).json()["id"]

    first = client.patch(_incomes(entity_id, f"/{income_id}"), json={"category": "7098"}, headers=headers)
    second = client.patch(_incomes(entity_id, f"/{income_id}"), json={"description": "x"}, headers=headers)

    assert first.json()["category"] == "7098"
    assert second.json()["category"] == "7098"


@pytest.mark.parametrize("category", ["623", "nope", None])
def test_a_patch_with_a_bad_or_null_account_is_rejected_and_changes_nothing(client, category):
    headers, entity_id = _setup(client)
    income_id = client.post(_incomes(entity_id), json={**INCOME, "category": "740"}, headers=headers).json()["id"]

    response = client.patch(_incomes(entity_id, f"/{income_id}"), json={"category": category}, headers=headers)

    assert response.status_code == 422
    assert client.get(_incomes(entity_id, f"/{income_id}"), headers=headers).json()["category"] == "740"


# --- no effect on figures ---------------------------------------------------------------------------


def _report(client, headers, entity_id, model):
    response = client.get(
        f"/api/v1/entities/{entity_id}/reports/{model}", params={"year": 2026, "quarter": 1}, headers=headers
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_category_changes_no_report_figure(client):
    headers = auth_headers(client)
    first, second = create_entity(client, headers), create_entity(client, headers, name="Otra", nif="87654321X")
    for entity_id, income_account, gasto_account in ((first, "705", "623"), (second, "7099", "6294")):
        client.post(_incomes(entity_id), json={**INCOME, "category": income_account}, headers=headers)
        client.post(_expenses(entity_id), json={**EXPENSE, "category": gasto_account}, headers=headers)

    for model in ("modelo-130", "modelo-303"):
        assert _report(client, headers, first, model) == _report(client, headers, second, model)
