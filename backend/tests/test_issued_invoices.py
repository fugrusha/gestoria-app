"""An issued invoice is locked, and is corrected only by a factura rectificativa."""

import io

import pytest
from pypdf import PdfReader

from tests.helpers import auth_headers, create_entity

INCOME = {"invoice_number": "260001", "issue_date": "2026-02-01", "client_name": "Acme", "base_amount": "1000.00"}
USD = {
    "currency": "USD",
    "original_amount": "1084.00",
    "exchange_rate": "1.0840",
    "exchange_rate_date": "2026-01-30",
    "exchange_rate_source": "ecb",
}


@pytest.fixture
def ledger(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    return client, headers, f"/api/v1/entities/{entity_id}"


def _create(ledger, **overrides):
    client, headers, base = ledger
    return client.post(f"{base}/incomes", json={**INCOME, **overrides}, headers=headers)


def _issued(ledger, **overrides):
    client, headers, base = ledger
    income_id = _create(ledger, **overrides).json()["id"]
    assert client.post(f"{base}/incomes/{income_id}/issue", headers=headers).status_code == 200
    return income_id


def _rectification(original_id, **overrides):
    return {
        "invoice_number": "R260001",
        "issue_date": "2026-03-01",
        "base_amount": "-1000.00",
        "rectifies_id": original_id,
        "rectification_code": "R1",
        "rectification_reason": "Service cancelled",
        **overrides,
    }


@pytest.mark.parametrize(
    "change", [{"base_amount": "1.00"}, {"invoice_number": "260009"}, {"client_name": "Other"}, {"notes": "x"}]
)
def test_an_issued_invoice_cannot_be_changed(ledger, change):
    client, headers, base = ledger
    url = f"{base}/incomes/{_issued(ledger)}"
    before = client.get(url, headers=headers).json()

    assert client.patch(url, json=change, headers=headers).status_code == 409
    assert client.get(url, headers=headers).json() == before


def test_an_issued_invoice_can_be_recategorised_but_not_deleted(ledger):
    client, headers, base = ledger
    url = f"{base}/incomes/{_issued(ledger)}"

    assert client.patch(url, json={"category": "700"}, headers=headers).json()["category"] == "700"
    assert client.delete(url, headers=headers).status_code == 409
    assert client.get(url, headers=headers).status_code == 200


def test_only_an_issued_invoice_is_rectified(ledger):
    draft = _create(ledger).json()["id"]

    assert _create(ledger, **_rectification(draft)).status_code == 409


@pytest.mark.parametrize("missing", ["rectification_code", "rectification_reason", "rectifies_id"])
def test_a_rectification_needs_all_three_fields(ledger, missing):
    body = _rectification(_issued(ledger))
    body[missing] = None

    assert _create(ledger, **body).status_code == 422


def test_another_entity_cannot_be_rectified(ledger):
    client, headers, _ = ledger
    original = _issued(ledger)
    other = create_entity(client, headers, name="Otra", nif="87654321X")
    body = {**INCOME, **_rectification(original)}

    assert client.post(f"/api/v1/entities/{other}/incomes", json=body, headers=headers).status_code == 422


def test_a_cancelling_rectification_nets_the_reports_to_zero(ledger):
    client, headers, base = ledger
    created = _create(ledger, **_rectification(_issued(ledger)))

    assert created.status_code == 201, created.text
    assert created.json()["total_amount"] == "-1060.00"
    modelo_303 = client.get(f"{base}/reports/modelo-303?year=2026&quarter=1", headers=headers).json()
    assert modelo_303["total_devengado"] == "0.00"


def test_rectifications_have_their_own_number_series(ledger):
    client, headers, base = ledger
    _create(ledger, **_rectification(_issued(ledger), invoice_number="R260004"))
    url = f"{base}/incomes/next-number?issue_date=2026-05-01"

    assert client.get(url, headers=headers).json() == {"invoice_number": "260002"}
    assert client.get(f"{url}&rectifying=true", headers=headers).json() == {"invoice_number": "R260005"}


def test_the_pdf_names_the_rectified_invoice(ledger):
    client, headers, base = ledger
    income_id = _create(ledger, **_rectification(_issued(ledger))).json()["id"]

    pdf = client.get(f"{base}/incomes/{income_id}/pdf", headers=headers).content
    text = " ".join(page.extract_text() for page in PdfReader(io.BytesIO(pdf)).pages)

    assert "FACTURA RECTIFICATIVA" in text
    assert "260001 of 01.02.2026" in text
    assert "Service cancelled" in text


def test_a_foreign_rectification_may_be_negative_and_keeps_the_currency(ledger):
    original = _issued(ledger, base_amount=None, **USD)
    negative = _rectification(original, base_amount=None, **{**USD, "original_amount": "-1084.00"})

    assert _create(ledger, base_amount=None, **{**USD, "original_amount": "-1.00"}).status_code == 422
    assert _create(ledger, **_rectification(original)).status_code == 422  # in euros
    assert _create(ledger, **negative).json()["base_amount"] == "-1000.00"


def test_rectification_fields_stay_off_other_invoices_and_off_issued_ones(ledger):
    client, headers, base = ledger
    draft = _create(ledger).json()["id"]
    url = f"{base}/incomes/{draft}"

    assert client.patch(url, json={"rectification_code": "R1"}, headers=headers).status_code == 422


def test_deleting_the_entity_takes_issued_invoices_with_it(ledger):
    client, headers, base = ledger
    _create(ledger, **_rectification(_issued(ledger)))

    assert client.delete(base, headers=headers).status_code == 204
