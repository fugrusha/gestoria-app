import itertools
import uuid
from datetime import date
from decimal import Decimal

import pytest

from app.core.categories import ExpenseCategory
from app.core.operations import OperationType
from app.models.entity import LegalEntity
from app.models.expense import Expense
from app.models.income import Income
from app.schemas.libro_registro import LibroReviewReason as Reason
from app.schemas.report import Modelo349ReviewReason
from app.services.libro_registro import load_libro_registro
from app.services.reports import _classify_349, _classify_349_expense
from tests.conftest import TestingSessionLocal
from tests.helpers import auth_headers, create_entity

# The invoice number is unique within an entity, so each helper call needs its own.
_numbers = itertools.count(1)


def _income(client, headers, entity_id, base="1000.00", on="2026-02-01", **extra):
    """A non-subject income to a German client unless told otherwise."""
    payload = {
        "invoice_number": f"N{next(_numbers)}",
        "issue_date": on,
        "client_name": "Acme GmbH",
        "client_country": "DE",
        "client_tax_id": "DE123456789",
        "operation_type": "non_subject",
        "base_amount": base,
        **extra,
    }
    response = client.post(f"/api/v1/entities/{entity_id}/incomes", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def _gasto(client, headers, entity_id, base="1000.00", on="2026-02-01", **extra):
    """A reverse-charge gasto from an Irish provider unless told otherwise."""
    payload = {
        "category": "6297",
        "expense_date": on,
        "provider_name": "Dublin Accounting Ltd",
        "provider_country": "IE",
        "provider_tax_id": "IE6388047V",
        "operation_type": "reverse_charge",
        "base_amount": base,
        **extra,
    }
    response = client.post(f"/api/v1/entities/{entity_id}/expenses", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def _modelo_349(client, headers, entity_id, year=2026, quarter=1):
    response = client.get(
        f"/api/v1/entities/{entity_id}/reports/modelo-349", params={"year": year, "quarter": quarter}, headers=headers
    )
    assert response.status_code == 200, response.text
    return response.json()


def _modelo_303(client, headers, entity_id, year=2026, quarter=1):
    response = client.get(
        f"/api/v1/entities/{entity_id}/reports/modelo-303", params={"year": year, "quarter": quarter}, headers=headers
    )
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture
def setup(client):
    headers = auth_headers(client)
    return client, headers, create_entity(client, headers)


def _operators(report, clave="S"):
    return [(o["country"], o["vat_number"], o["base"]) for o in report["operadores"] if o["clave"] == clave]


def _totals(report):
    """{key: (base, operator count)}, which also checks that both keys are always there."""
    assert [t["clave"] for t in report["totales"]] == ["S", "I"]
    return {t["clave"]: (t["base"], t["operadores"]) for t in report["totales"]}


# --- grouping and totals ---


def test_one_client_with_two_incomes_is_one_operator(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00", invoice_number="A")
    _income(client, headers, entity_id, base="500.00", invoice_number="B", on="2026-03-01")

    report = _modelo_349(client, headers, entity_id)

    assert report["period"] == "2026-T1"
    assert _operators(report) == [("DE", "DE123456789", "1500.00")]
    assert report["operadores"][0]["clave"] == "S"
    assert report["operadores"][0]["operaciones"] == 2
    assert _totals(report) == {"S": ("1500.00", 1), "I": ("0.00", 0)}


def test_two_clients_are_two_operators_ordered_by_country_then_vat(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="800.00", client_name="Acme Ltd", client_country="IE", client_tax_id="IE6388047V")
    _income(client, headers, entity_id, base="300.00", client_name="Zeta SAS", client_country="FR", client_tax_id="FR12345678901")
    _income(client, headers, entity_id, base="100.00")

    report = _modelo_349(client, headers, entity_id)

    assert _operators(report) == [
        ("DE", "DE123456789", "100.00"),
        ("FR", "FR12345678901", "300.00"),
        ("IE", "IE6388047V", "800.00"),
    ]
    assert _totals(report)["S"] == ("1200.00", 3)


def test_operator_is_named_after_the_latest_income(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, client_name="Old Name GmbH", on="2026-01-10")
    _income(client, headers, entity_id, client_name="New Name GmbH", on="2026-03-10")
    _income(client, headers, entity_id, client_name="Middle GmbH", on="2026-02-10")

    report = _modelo_349(client, headers, entity_id)

    assert [o["name"] for o in report["operadores"]] == ["New Name GmbH"]


def test_empty_quarter_succeeds_with_nothing(setup):
    client, headers, entity_id = setup

    report = _modelo_349(client, headers, entity_id)

    assert report == {
        "period": "2026-T1",
        "operadores": [],
        "totales": [
            {"clave": "S", "base": "0.00", "operadores": 0},
            {"clave": "I", "base": "0.00", "operadores": 0},
        ],
        "revisar": [],
    }


# --- eligibility ---


@pytest.mark.parametrize(
    "extra",
    [
        {"operation_type": "taxable"},
        {"operation_type": "exempt"},
        {"operation_type": "reverse_charge"},
        {"client_country": "ES", "client_tax_id": "B12345678"},
        {"client_country": "US", "client_tax_id": "12-3456789"},
        {"client_country": "GB", "client_tax_id": "GB123456789"},
        {"client_country": "XI", "client_tax_id": "XI123456789"},
        {"client_country": "CH", "client_tax_id": None},
    ],
)
def test_other_incomes_are_neither_reported_nor_reviewed(setup, extra):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, **extra)

    report = _modelo_349(client, headers, entity_id)

    assert report["operadores"] == []
    assert report["revisar"] == []


def test_taxable_income_without_country_is_not_reviewed(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, operation_type="taxable", client_country=None, client_tax_id=None)

    assert _modelo_349(client, headers, entity_id)["revisar"] == []


def test_greek_client_qualifies_with_the_el_prefix(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, client_country="GR", client_tax_id="EL123456789")

    assert _operators(_modelo_349(client, headers, entity_id)) == [("GR", "EL123456789", "1000.00")]


def test_vat_numbers_are_normalised_into_one_operator(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00", client_tax_id="de 123 456 789")
    _income(client, headers, entity_id, base="500.00", client_tax_id="DE123456789")
    _income(client, headers, entity_id, base="1.00", client_tax_id="de.123-456.789")

    assert _operators(_modelo_349(client, headers, entity_id)) == [("DE", "DE123456789", "1501.00")]


# --- review list ---


def test_income_without_country_is_reviewed_not_counted(setup):
    client, headers, entity_id = setup
    income = _income(client, headers, entity_id, base="200.00", client_country=None, invoice_number="X-1", client_name="Mystery")

    report = _modelo_349(client, headers, entity_id)

    assert report["operadores"] == []
    assert _totals(report)["S"] == ("0.00", 0)
    assert report["revisar"] == [
        {
            "source": "income",
            "entry_id": income["id"],
            "reference": "X-1",
            "date": "2026-02-01",
            "party_name": "Mystery",
            "reason": "missing_country",
        }
    ]


@pytest.mark.parametrize("tax_id", [None, "", "  ", "-"])
def test_eu_client_without_vat_number_is_reviewed(setup, tax_id):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, client_tax_id=tax_id)

    report = _modelo_349(client, headers, entity_id)

    assert [item["reason"] for item in report["revisar"]] == ["missing_vat_number"]
    assert report["operadores"] == []


def test_vat_number_without_a_prefix_is_a_prefix_mismatch(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, client_tax_id="123456789")

    assert [item["reason"] for item in _modelo_349(client, headers, entity_id)["revisar"]] == ["vat_prefix_mismatch"]


@pytest.mark.parametrize(
    ("country", "tax_id"),
    [("DE", "FR12345678901"), ("GR", "GR123456789"), ("DE", "123456789")],
)
def test_a_mismatching_prefix_is_reviewed(country, tax_id):
    """The API refuses to store a mismatching prefix, so a row like this can only be legacy
    data; the report still has to place it, which is checked on the classification itself."""
    income = Income(operation_type=OperationType.NON_SUBJECT, client_country=country, client_tax_id=tax_id)

    assert _classify_349(income) == Modelo349ReviewReason.VAT_PREFIX_MISMATCH


def test_a_matching_prefix_is_placed_with_its_normalised_number():
    income = Income(operation_type=OperationType.NON_SUBJECT, client_country="GR", client_tax_id="el 123 456 789")

    assert _classify_349(income) == ("GR", "EL123456789")


def test_review_does_not_change_totals(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="800.00")
    _income(client, headers, entity_id, base="200.00", client_country=None)

    report = _modelo_349(client, headers, entity_id)

    assert _totals(report)["S"] == ("800.00", 1)
    assert len(report["revisar"]) == 1


def test_review_items_are_ordered_by_date_then_invoice_number(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, client_country=None, invoice_number="B", on="2026-02-01")
    _income(client, headers, entity_id, client_country=None, invoice_number="C", on="2026-01-01")
    _income(client, headers, entity_id, client_country=None, invoice_number="A", on="2026-02-01")

    assert [i["reference"] for i in _modelo_349(client, headers, entity_id)["revisar"]] == ["C", "A", "B"]


# --- operators whose total is not positive ---


def test_credit_note_that_cancels_the_invoice_flags_the_operator(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00", invoice_number="INV")
    _income(client, headers, entity_id, base="-1000.00", invoice_number="CN")

    operator = _modelo_349(client, headers, entity_id)["operadores"][0]

    assert operator["base"] == "0.00"
    assert operator["revisar"] is True


def test_credit_note_beyond_the_invoice_is_negative_and_flagged(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="100.00")
    _income(client, headers, entity_id, base="-150.00")

    operator = _modelo_349(client, headers, entity_id)["operadores"][0]

    assert (operator["base"], operator["revisar"]) == ("-50.00", True)


def test_smaller_credit_note_leaves_a_positive_operator(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00")
    _income(client, headers, entity_id, base="-300.00")

    operator = _modelo_349(client, headers, entity_id)["operadores"][0]

    assert (operator["base"], operator["revisar"]) == ("700.00", False)


# --- period and entity ---


def test_quarter_boundaries(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1.00", on="2026-03-31")
    _income(client, headers, entity_id, base="2.00", on="2026-04-01")
    _income(client, headers, entity_id, base="4.00", on="2026-12-31")

    assert _operators(_modelo_349(client, headers, entity_id, quarter=1)) == [("DE", "DE123456789", "1.00")]
    assert _operators(_modelo_349(client, headers, entity_id, quarter=2)) == [("DE", "DE123456789", "2.00")]
    assert _operators(_modelo_349(client, headers, entity_id, quarter=4)) == [("DE", "DE123456789", "4.00")]
    assert _modelo_349(client, headers, entity_id, quarter=3)["operadores"] == []


def test_other_years_are_excluded(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, on="2025-02-01")

    assert _modelo_349(client, headers, entity_id)["operadores"] == []
    assert len(_modelo_349(client, headers, entity_id, year=2025)["operadores"]) == 1


def test_other_entities_are_excluded(setup):
    client, headers, entity_id = setup
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    other_headers = auth_headers(client, email="someone.else@example.com")
    stranger_entity_id = create_entity(client, other_headers, name="Ajena", nif="11111111H")
    _income(client, headers, entity_id, base="10.00")
    _income(client, headers, other_entity_id, base="20.00")
    _income(client, other_headers, stranger_entity_id, base="40.00")

    report = _modelo_349(client, headers, entity_id)

    assert _totals(report)["S"] == ("10.00", 1)


def test_entity_owned_by_someone_else_is_404(setup):
    client, headers, entity_id = setup
    other_headers = auth_headers(client, email="someone.else@example.com")

    response = client.get(
        f"/api/v1/entities/{entity_id}/reports/modelo-349", params={"year": 2026, "quarter": 1}, headers=other_headers
    )

    assert response.status_code == 404
    missing = client.get(
        "/api/v1/entities/00000000-0000-0000-0000-000000000000/reports/modelo-349",
        params={"year": 2026, "quarter": 1},
        headers=other_headers,
    )
    assert missing.status_code == 404


def test_unauthenticated_request_is_401(setup):
    client, _, entity_id = setup

    response = client.get(f"/api/v1/entities/{entity_id}/reports/modelo-349", params={"year": 2026, "quarter": 1})

    assert response.status_code == 401


@pytest.mark.parametrize("quarter", [0, 5, -1])
def test_invalid_quarter_is_422(setup, quarter):
    client, headers, entity_id = setup

    response = client.get(
        f"/api/v1/entities/{entity_id}/reports/modelo-349", params={"year": 2026, "quarter": quarter}, headers=headers
    )

    assert response.status_code == 422


def test_quarter_and_year_are_required(setup):
    client, headers, entity_id = setup

    assert client.get(f"/api/v1/entities/{entity_id}/reports/modelo-349", params={"year": 2026}, headers=headers).status_code == 422
    assert client.get(f"/api/v1/entities/{entity_id}/reports/modelo-349", params={"quarter": 1}, headers=headers).status_code == 422


# --- consistency with Modelo 303 ---


def test_total_equals_the_303_non_subject_figure_when_every_such_income_is_an_eu_service(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00")
    _income(client, headers, entity_id, base="250.50", client_country="FR", client_tax_id="FR12345678901")

    assert _totals(_modelo_349(client, headers, entity_id))["S"][0] == _modelo_303(client, headers, entity_id)["operaciones_no_sujetas"]


def test_total_is_lower_by_the_base_of_non_eu_non_subject_incomes(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00")
    _income(client, headers, entity_id, base="300.00", client_country="US", client_tax_id=None)

    assert _totals(_modelo_349(client, headers, entity_id))["S"][0] == "1000.00"
    assert _modelo_303(client, headers, entity_id)["operaciones_no_sujetas"] == "1300.00"


def test_incomes_in_review_are_still_in_the_303_non_subject_figure(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00")
    _income(client, headers, entity_id, base="200.00", client_country=None)

    assert _totals(_modelo_349(client, headers, entity_id))["S"][0] == "1000.00"
    assert _modelo_303(client, headers, entity_id)["operaciones_no_sujetas"] == "1200.00"


# --- the other models do not notice client countries ---


def test_303_and_390_are_identical_with_and_without_client_countries(setup):
    client, headers, with_countries = setup
    without_countries = create_entity(client, headers, name="Sin paises", nif="87654321X")
    entries = [
        dict(base="1000.00", operation_type="non_subject", client_name="Acme GmbH", on="2026-02-01"),
        dict(base="400.00", operation_type="taxable", client_name="Local SL", on="2026-02-02"),
        dict(base="300.00", operation_type="exempt", client_name="Exempt SL", on="2026-05-03"),
        dict(base="150.00", operation_type="non_subject", client_name="US Inc", on="2026-08-04"),
    ]
    countries = {"Acme GmbH": ("DE", "DE123456789"), "Local SL": ("ES", "B12345678"), "US Inc": ("US", None)}
    for entry in entries:
        base, on, operation_type, name = entry["base"], entry["on"], entry["operation_type"], entry["client_name"]
        common = dict(base=base, on=on, operation_type=operation_type, client_name=name)
        country, tax_id = countries.get(name, (None, None))
        _income(client, headers, with_countries, client_country=country, client_tax_id=tax_id, **common)
        _income(client, headers, without_countries, client_country=None, client_tax_id=None, **common)

    for quarter in (1, 2, 3, 4):
        assert _modelo_303(client, headers, with_countries, quarter=quarter) == _modelo_303(
            client, headers, without_countries, quarter=quarter
        )
    first = client.get(f"/api/v1/entities/{with_countries}/reports/modelo-390", params={"year": 2026}, headers=headers)
    second = client.get(f"/api/v1/entities/{without_countries}/reports/modelo-390", params={"year": 2026}, headers=headers)
    assert first.status_code == second.status_code == 200
    assert first.json() == second.json()


# --- key I: services bought (reverse-charge gastos from EU providers) ---


def test_two_gastos_from_one_provider_are_one_operator_of_key_i(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, base="200.00", invoice_number="P-1")
    _gasto(client, headers, entity_id, base="100.00", invoice_number="P-2", on="2026-03-10")

    report = _modelo_349(client, headers, entity_id)

    assert _operators(report, "I") == [("IE", "IE6388047V", "300.00")]
    assert report["operadores"][0]["clave"] == "I"
    assert report["operadores"][0]["operaciones"] == 2
    assert _totals(report) == {"S": ("0.00", 0), "I": ("300.00", 1)}


def test_one_counterparty_on_both_sides_is_two_operators_and_two_totals(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, base="1000.00")
    _gasto(client, headers, entity_id, base="250.00", provider_country="DE", provider_tax_id="DE123456789")

    report = _modelo_349(client, headers, entity_id)

    assert [(o["clave"], o["vat_number"], o["base"]) for o in report["operadores"]] == [
        ("S", "DE123456789", "1000.00"),
        ("I", "DE123456789", "250.00"),
    ]
    assert _totals(report) == {"S": ("1000.00", 1), "I": ("250.00", 1)}


def test_operators_are_ordered_by_key_then_country_then_vat(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, provider_country="IE", provider_tax_id="IE6388047V")
    _gasto(client, headers, entity_id, provider_country="DE", provider_tax_id="DE123456789")
    _income(client, headers, entity_id, client_country="FR", client_tax_id="FR12345678901")

    report = _modelo_349(client, headers, entity_id)

    assert [(o["clave"], o["country"]) for o in report["operadores"]] == [("S", "FR"), ("I", "DE"), ("I", "IE")]


def test_provider_is_named_after_the_latest_gasto(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, provider_name="Old Ltd", on="2026-01-10")
    _gasto(client, headers, entity_id, provider_name="New Ltd", on="2026-03-10")
    _gasto(client, headers, entity_id, provider_name="Middle Ltd", on="2026-02-10")

    assert [o["name"] for o in _modelo_349(client, headers, entity_id)["operadores"]] == ["New Ltd"]


@pytest.mark.parametrize(
    "extra",
    [
        {"operation_type": "taxable"},
        {"operation_type": "exempt"},
        {"operation_type": "non_subject"},
        {"provider_country": "ES", "provider_tax_id": "B12345678"},
        {"provider_country": "US", "provider_tax_id": "12-3456789"},
        {"provider_country": "GB", "provider_tax_id": "GB123456789"},
        {"provider_country": "CH", "provider_tax_id": None},
    ],
)
def test_other_gastos_are_neither_reported_nor_reviewed(setup, extra):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, **extra)

    report = _modelo_349(client, headers, entity_id)

    assert report["operadores"] == []
    assert report["revisar"] == []


def test_taxable_gasto_without_country_is_not_reviewed(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, operation_type="taxable", provider_country=None, provider_tax_id=None)

    assert _modelo_349(client, headers, entity_id)["revisar"] == []


def test_greek_provider_qualifies_with_the_el_prefix(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, provider_country="GR", provider_tax_id="EL123456789")

    assert _operators(_modelo_349(client, headers, entity_id), "I") == [("GR", "EL123456789", "1000.00")]


def test_provider_vat_numbers_are_normalised_into_one_operator(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, base="100.00", provider_tax_id="ie 638 8047V")
    _gasto(client, headers, entity_id, base="50.00", provider_tax_id="IE6388047V")

    assert _operators(_modelo_349(client, headers, entity_id), "I") == [("IE", "IE6388047V", "150.00")]


def test_gasto_without_country_is_reviewed_not_counted(setup):
    client, headers, entity_id = setup
    gasto = _gasto(client, headers, entity_id, base="90.00", provider_country=None, invoice_number="P-9", provider_name="Mystery")

    report = _modelo_349(client, headers, entity_id)

    assert report["operadores"] == []
    assert _totals(report)["I"] == ("0.00", 0)
    assert report["revisar"] == [
        {
            "source": "expense",
            "entry_id": gasto["id"],
            "reference": "P-9",
            "date": "2026-02-01",
            "party_name": "Mystery",
            "reason": "missing_country",
        }
    ]


@pytest.mark.parametrize("tax_id", [None, "", "  ", "-"])
def test_eu_provider_without_vat_number_is_reviewed(setup, tax_id):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, provider_tax_id=tax_id)

    report = _modelo_349(client, headers, entity_id)

    assert [item["reason"] for item in report["revisar"]] == ["missing_vat_number"]
    assert report["operadores"] == []


def test_gasto_without_an_invoice_number_is_reviewed_with_no_reference(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, provider_country=None)

    (item,) = _modelo_349(client, headers, entity_id)["revisar"]

    assert (item["source"], item["reference"]) == ("expense", None)


@pytest.mark.parametrize(
    ("country", "tax_id"),
    [("IE", "DE123456789"), ("GR", "GR123456789"), ("DE", "123456789")],
)
def test_a_gasto_with_a_mismatching_prefix_is_reviewed(country, tax_id):
    """The API refuses to store a mismatching prefix, so a row like this can only be legacy
    data; the report still has to place it, which is checked on the classification itself."""
    expense = Expense(operation_type=OperationType.REVERSE_CHARGE, provider_country=country, provider_tax_id=tax_id)

    assert _classify_349_expense(expense) == Modelo349ReviewReason.VAT_PREFIX_MISMATCH


def test_a_matching_provider_prefix_is_placed_with_its_normalised_number():
    expense = Expense(operation_type=OperationType.REVERSE_CHARGE, provider_country="GR", provider_tax_id="el 123 456 789")

    assert _classify_349_expense(expense) == ("GR", "EL123456789")


def test_incomes_and_gastos_to_review_are_in_one_list_ordered_by_date_then_reference(setup):
    client, headers, entity_id = setup
    _income(client, headers, entity_id, client_country=None, invoice_number="B", on="2026-02-01")
    _gasto(client, headers, entity_id, provider_country=None, invoice_number="A", on="2026-02-01")
    _gasto(client, headers, entity_id, provider_country=None, on="2026-01-15")
    _income(client, headers, entity_id, client_country=None, invoice_number="C", on="2026-03-01")

    items = _modelo_349(client, headers, entity_id)["revisar"]

    assert [(i["source"], i["reference"], i["date"]) for i in items] == [
        ("expense", None, "2026-01-15"),
        ("expense", "A", "2026-02-01"),
        ("income", "B", "2026-02-01"),
        ("income", "C", "2026-03-01"),
    ]


def test_review_does_not_change_the_key_i_totals(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, base="400.00")
    _gasto(client, headers, entity_id, base="90.00", provider_country=None)

    report = _modelo_349(client, headers, entity_id)

    assert _totals(report)["I"] == ("400.00", 1)
    assert len(report["revisar"]) == 1


def test_provider_credit_note_that_cancels_the_invoice_flags_the_operator(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, base="1000.00", invoice_number="INV")
    _gasto(client, headers, entity_id, base="-1000.00", invoice_number="CN")

    operator = _modelo_349(client, headers, entity_id)["operadores"][0]

    assert (operator["clave"], operator["base"], operator["revisar"]) == ("I", "0.00", True)


def test_gasto_quarter_boundaries_follow_the_expense_date(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, base="1.00", on="2026-06-30")
    _gasto(client, headers, entity_id, base="2.00", on="2026-07-01")

    assert _operators(_modelo_349(client, headers, entity_id, quarter=2), "I") == [("IE", "IE6388047V", "1.00")]
    assert _operators(_modelo_349(client, headers, entity_id, quarter=3), "I") == [("IE", "IE6388047V", "2.00")]
    assert _modelo_349(client, headers, entity_id, quarter=1)["operadores"] == []


def test_gastos_of_other_entities_are_excluded(setup):
    client, headers, entity_id = setup
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    other_headers = auth_headers(client, email="someone.else@example.com")
    stranger_entity_id = create_entity(client, other_headers, name="Ajena", nif="11111111H")
    _gasto(client, headers, entity_id, base="10.00")
    _gasto(client, headers, other_entity_id, base="20.00")
    _gasto(client, other_headers, stranger_entity_id, base="40.00")

    assert _totals(_modelo_349(client, headers, entity_id))["I"] == ("10.00", 1)


# --- key I and Modelo 303 ---


def test_key_i_total_equals_the_303_reverse_charge_figure_when_every_such_gasto_qualifies(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, base="1000.00")
    _gasto(client, headers, entity_id, base="250.50", provider_country="FR", provider_tax_id="FR12345678901")

    key_i = _totals(_modelo_349(client, headers, entity_id))["I"][0]

    assert key_i == _modelo_303(client, headers, entity_id)["inversion_sujeto_pasivo_gastos"] == "1250.50"


def test_key_i_total_is_lower_by_the_base_of_a_non_eu_providers_gasto(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, base="1000.00")
    _gasto(client, headers, entity_id, base="300.00", provider_country="US", provider_tax_id=None)

    assert _totals(_modelo_349(client, headers, entity_id))["I"][0] == "1000.00"
    assert _modelo_303(client, headers, entity_id)["inversion_sujeto_pasivo_gastos"] == "1300.00"


def test_gastos_in_review_are_still_in_the_303_reverse_charge_figure(setup):
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, base="1000.00")
    _gasto(client, headers, entity_id, base="200.00", provider_country=None)

    assert _totals(_modelo_349(client, headers, entity_id))["I"][0] == "1000.00"
    assert _modelo_303(client, headers, entity_id)["inversion_sujeto_pasivo_gastos"] == "1200.00"


def test_303_and_390_are_identical_with_and_without_provider_countries(setup):
    client, headers, with_countries = setup
    without_countries = create_entity(client, headers, name="Sin paises", nif="87654321X")
    entries = [
        dict(base="1000.00", operation_type="reverse_charge", provider_name="Dublin Ltd", on="2026-02-01"),
        dict(base="400.00", operation_type="taxable", provider_name="Local SL", on="2026-02-02"),
        dict(base="150.00", operation_type="reverse_charge", provider_name="US Inc", on="2026-08-04"),
    ]
    countries = {"Dublin Ltd": ("IE", "IE6388047V"), "Local SL": ("ES", "B12345678"), "US Inc": ("US", None)}
    for entry in entries:
        country, tax_id = countries[entry["provider_name"]]
        _gasto(client, headers, with_countries, provider_country=country, provider_tax_id=tax_id, **entry)
        _gasto(client, headers, without_countries, provider_country=None, provider_tax_id=None, **entry)

    for quarter in (1, 2, 3, 4):
        assert _modelo_303(client, headers, with_countries, quarter=quarter) == _modelo_303(
            client, headers, without_countries, quarter=quarter
        )
    first = client.get(f"/api/v1/entities/{with_countries}/reports/modelo-390", params={"year": 2026}, headers=headers)
    second = client.get(f"/api/v1/entities/{without_countries}/reports/modelo-390", params={"year": 2026}, headers=headers)
    assert first.status_code == second.status_code == 200
    assert first.json() == second.json()


# --- key I and the libro registro's clave 09 ---


def test_key_i_operators_match_the_libro_registro_clave_09_rows(setup):
    """The 349's key I and the libro's clave 09 both come from reverse charge on an EU provider, so on
    ordinary data they agree: the same providers with the same bases.

    They differ where the libro's own checks apply, which the 349 does not share: a gasto the libro
    cannot write (an invoice number over 40 characters, here) has no row there but still counts in the
    349. A prefix that disagrees with the country is set aside in both, never counted, though each
    names its own reason (the libro's refuses the whole file, the 349's only lists the gasto).
    """
    client, headers, entity_id = setup
    _gasto(client, headers, entity_id, base="200.00", invoice_number="P-1")
    _gasto(client, headers, entity_id, base="100.00", invoice_number="P-2", on="2026-03-10")
    _gasto(client, headers, entity_id, base="75.50", invoice_number="D-1", provider_country="DE", provider_tax_id="DE123456789")
    _gasto(client, headers, entity_id, base="9.00", operation_type="taxable", provider_country="ES", provider_tax_id="B12345678")
    _gasto(client, headers, entity_id, base="40.00", invoice_number="X" * 41, provider_country="FR", provider_tax_id="FR12345678901")
    with TestingSessionLocal() as db:
        # A legacy row: the API refuses to store a prefix that disagrees with the country.
        db.add(
            Expense(
                entity_id=uuid.UUID(entity_id),
                category=ExpenseCategory.A6297,
                provider_name="Legacy",
                provider_country="IE",
                provider_tax_id="DE999999999",
                expense_date=date(2026, 2, 5),
                base_amount=Decimal("5.00"),
                operation_type=OperationType.REVERSE_CHARGE,
            )
        )
        db.commit()
        book = load_libro_registro(db, db.get(LegalEntity, uuid.UUID(entity_id)), 2026, 1)

    report = _modelo_349(client, headers, entity_id)

    in_349 = {vat: base for _, vat, base in _operators(report, "I")}
    in_libro: dict[str, Decimal] = {}
    for row in book.invoice_rows:
        if row.clave == "09":
            in_libro[row.identificacion.id] = in_libro.get(row.identificacion.id, Decimal("0")) + row.base_imponible
    assert in_libro == {"IE6388047V": Decimal("300.00"), "DE123456789": Decimal("75.50")}
    # Every provider the libro writes is a key I operator with the same base ...
    assert {vat: Decimal(in_349[vat]) for vat in in_libro} == in_libro
    # ... and the one it cannot write (number over 40 characters) is only in the 349.
    assert set(in_349) - set(in_libro) == {"FR12345678901"}
    # The mismatching legacy row is in neither, and both list it.
    assert [(i["source"], i["reason"]) for i in report["revisar"]] == [("expense", "vat_prefix_mismatch")]
    assert Reason.VAT_PREFIX_MISMATCH in [item.reason for item in book.review]


def test_a_non_subject_usd_income_to_an_eu_client_is_reported_by_its_euro_base(setup):
    client, headers, entity_id = setup
    payload = {
        "invoice_number": f"N{next(_numbers)}",
        "issue_date": "2026-02-01",
        "client_name": "Acme GmbH",
        "client_country": "DE",
        "client_tax_id": "DE123456789",
        "operation_type": "non_subject",
        "currency": "USD",
        "original_amount": "1000.00",
        "exchange_rate": "1.0840",
        "exchange_rate_date": "2026-01-30",
        "exchange_rate_source": "ecb",
    }
    assert client.post(f"/api/v1/entities/{entity_id}/incomes", json=payload, headers=headers).status_code == 201

    report = _modelo_349(client, headers, entity_id)

    assert _operators(report) == [("DE", "DE123456789", "922.51")]
    assert _totals(report)["S"] == ("922.51", 1)
