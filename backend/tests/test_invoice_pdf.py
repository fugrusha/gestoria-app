import io
from datetime import date
from decimal import Decimal

import pytest
from pypdf import PdfReader

from app.core.currencies import ExchangeRateSource
from app.core.operations import OperationType
from app.models.entity import LegalEntity
from app.models.income import Income
from app.services.invoice_pdf import render_invoice
from tests.helpers import auth_headers, create_entity

# --- rendering (invoice-pdf), without HTTP ---


def _entity(**fields) -> LegalEntity:
    values = {"name": "Nataliia Cherniavska", "nif": "Z1234567X", "address": "Av. de França 45\n46023 Valencia"}
    values.update(email="n@example.com", phone="+34 600 000 000")
    return LegalEntity(**{**values, **fields})


def _income(**fields) -> Income:
    values = {
        "invoice_number": "260001",
        "issue_date": date(2026, 7, 31),
        "client_name": "Lanars LTD",
        "client_tax_id": "SC743099",
        "client_country": "GB",
        "client_address": "39/5 Granton Crescent\nEdinburgh EH5 1EJ",
        "description": "Provision of services under contract",
        "base_amount": Decimal("855.00"),
        "iva_rate": Decimal("21.00"),
        "irpf_withholding_rate": Decimal("0.00"),
        "operation_type": OperationType.TAXABLE,
        "notes": None,
        "payment_iban": "ES2501825319720001359176",
    }
    return Income(**{**values, **fields})


def _text(pdf: bytes) -> str:
    return "\n".join(page.extract_text() for page in PdfReader(io.BytesIO(pdf)).pages)


def _squashed(text: str) -> str:
    """Wrapping puts line breaks inside long values; compare without any whitespace."""
    return "".join(text.split())


def _render(income=None, entity=None) -> str:
    return _text(render_invoice(income or _income(), entity or _entity()))


def test_a_pdf_document_is_produced():
    pdf = render_invoice(_income(), _entity())

    assert pdf.startswith(b"%PDF")
    assert len(PdfReader(io.BytesIO(pdf)).pages) == 1


def test_complete_invoice_prints_the_income_and_the_parties():
    text = _render()

    for expected in (
        "260001",
        "31.07.2026",
        "Nataliia Cherniavska",
        "Av. de França 45",
        "46023 Valencia",
        "n@example.com",
        "+34 600 000 000",
        "Lanars LTD",
        "SC743099",
        "39/5 Granton Crescent",
        "Edinburgh EH5 1EJ",
        "Provision of services under contract",
        "855,00",
        "ES25 0182 5319 7200 0135 9176",
    ):
        assert expected in text
    assert text.count("855,00") >= 3  # price, total of the line, subtotal


def test_quantity_is_one():
    lines = [line.strip() for line in _render().splitlines()]

    assert "1 Provision of services under contract 855,00 855,00" in lines


def test_the_vat_number_is_es_plus_the_nif():
    text = _render(entity=_entity(nif="Z1234567X"))

    assert "Z1234567X" in text
    assert "ESZ1234567X" in _squashed(text)


def test_payment_by_bank_transfer_with_the_iban_in_groups_of_four():
    text = _render()

    assert "Bank transfer" in text
    assert "IBAN" in text
    assert "ES25 0182 5319 7200 0135 9176" in text


def test_an_income_with_no_payment_iban_has_no_payment_section():
    text = _render(_income(payment_iban=None))

    for absent in ("Payment", "IBAN", "Bank transfer"):
        assert absent not in text


def test_a_500_character_description_is_printed_whole_and_wrapped():
    description = ("lorem ipsum dolor " * 40)[:499] + "z"
    assert len(description) == 500

    text = _render(_income(description=description))

    assert _squashed(description) in _squashed(text)
    assert max(len(line) for line in text.splitlines()) < 120


def test_entity_with_only_name_and_nif_has_no_blanks_and_no_payment_section():
    entity = _entity(address=None, email=None, phone=None)

    text = _render(_income(payment_iban=None), entity=entity)

    assert "Nataliia Cherniavska" in text
    assert "Z1234567X" in text
    assert "ESZ1234567X" in _squashed(text)
    for absent in ("Payment", "IBAN", "Bank transfer", "Phone", "E-mail", "None"):
        assert absent not in text
    # the issuer block lists no empty label: Address belongs to the client only here
    assert text.count("Address") == 1


def test_client_without_tax_id_country_or_address_prints_the_name_only():
    income = _income(client_tax_id=None, client_country=None, client_address=None)

    text = _render(income)

    assert "Lanars LTD" in text
    assert "Country" not in text
    assert "None" not in text
    # Tax ID appears once, for the issuer
    assert text.count("Tax ID") == 1


def test_blank_description_and_no_notes_leave_nothing_behind():
    text = _render(_income(description=None, notes=None))

    assert "Notes" not in text
    assert "None" not in text


def test_taxable_invoice_with_withholding():
    income = _income(base_amount=Decimal("1000.00"), iva_rate=Decimal("21.00"), irpf_withholding_rate=Decimal("15.00"))

    text = _render(income)

    assert "1.000,00" in text
    assert "VAT 21 %" in text
    assert "210,00" in text
    assert "IRPF withholding 15 %" in text
    assert "-150,00" in text
    assert "1.060,00" in text


def test_thousands_and_cents():
    assert "1.234,50" in _render(_income(base_amount=Decimal("1234.50")))


def test_currency_is_stated():
    assert "EUR" in _render()


def test_no_withholding_line_at_rate_zero():
    text = _render(_income(irpf_withholding_rate=Decimal("0.00")))

    assert "withholding" not in text.lower()


def test_labels_are_english_and_user_text_is_untouched():
    description = "Prestación de servicios / Provision of services"

    text = _render(_income(description=description, notes="Observaciones: pago a 30 días"))

    for label in ("INVOICE", "Invoice no.", "Date", "Description", "Quantity", "Subtotal", "TOTAL", "Notes", "Issuer", "Client"):
        assert label in text
    assert _squashed(description) in _squashed(text)
    assert "Observaciones: pago a 30 días" in text
    for spanish in ("FACTURA", "Fecha", "Cantidad", "Descripcion"):
        assert spanish not in text


@pytest.mark.parametrize("operation", [OperationType.NON_SUBJECT, OperationType.EXEMPT, OperationType.REVERSE_CHARGE])
def test_non_taxable_operations_print_vat_not_applicable_whatever_the_stored_rate(operation):
    text = _render(_income(operation_type=operation, iva_rate=Decimal("21.00")))

    assert "VAT not applicable" in text
    assert "21 %" not in text
    assert "VAT 21" not in text
    assert "VAT 0" not in text
    assert "855,00" in text
    assert "0,00" not in text.replace("855,00", "")


def test_taxable_at_zero_rate_prints_the_rate_and_zero_amount():
    text = _render(_income(iva_rate=Decimal("0.00")))

    assert "VAT 0 %" in text
    assert "0,00" in text
    assert "VAT not applicable" not in text


# --- foreign currency ---


def _usd_income(**fields) -> Income:
    values = {
        "currency": "USD",
        "original_amount": Decimal("1000.00"),
        "exchange_rate": Decimal("1.0840"),
        "exchange_rate_date": date(2026, 11, 14),
        "exchange_rate_source": ExchangeRateSource.ECB,
        "base_amount": Decimal("922.51"),  # what the API derives: 1000.00 / 1.0840
        "irpf_withholding_rate": Decimal("15.00"),
        "description": "Consulting",
    }
    return _income(**{**values, **fields})


def test_taxable_usd_invoice_prints_its_amounts_in_dollars():
    text = _render(_usd_income())

    assert "Price, USD" in text and "Total, USD" in text and "TOTAL, USD" in text
    assert text.count("1.000,00") >= 3  # price, line total, subtotal
    for expected in ("VAT 21 %", "210,00", "IRPF withholding 15 %", "-150,00", "1.060,00"):
        assert expected in text


def test_a_usd_invoice_has_no_euro_total_and_does_not_show_the_euro_base():
    text = _render(_usd_income())

    assert "EUR" in text  # the cuota line and the rate line name the euro...
    assert "TOTAL, EUR" not in text and "Total, EUR" not in text and "Price, EUR" not in text
    assert "922,51" not in text  # ...but the converted base is not printed as the invoice's amount
    assert "TOTAL, USD" in text


def test_a_taxable_usd_invoice_states_the_cuota_in_euros_and_the_ecb_rate_with_its_date():
    text = _render(_usd_income())

    assert "VAT amount, EUR" in text
    assert "193,73" in text  # 922.51 * 21 %, the figure the 303 reads
    assert "Exchange rate: 1 EUR = 1,0840 USD (ECB reference rate, 14.11.2026)" in _norm(text)


def test_a_manual_rate_says_so_and_is_neither_an_ecb_nor_a_banco_de_espana_rate():
    text = _render(_usd_income(exchange_rate=Decimal("1.1"), exchange_rate_source=ExchangeRateSource.MANUAL))

    assert "Exchange rate: 1 EUR = 1,1000 USD (rate entered manually, 14.11.2026)" in _norm(text)
    assert "ECB" not in text.replace("VAT amount, EUR", "")
    assert "Banco de" not in text


def test_the_rate_keeps_every_digit():
    text = _render(_usd_income(exchange_rate=Decimal("1.08475")))

    assert "1 EUR = 1,08475 USD" in _norm(text)


@pytest.mark.parametrize("operation", [OperationType.NON_SUBJECT, OperationType.EXEMPT, OperationType.REVERSE_CHARGE])
def test_a_usd_invoice_without_vat_prints_no_euro_line_and_no_rate_line(operation):
    text = _render(_usd_income(operation_type=operation))

    assert "VAT not applicable" in text
    assert "VAT amount, EUR" not in text
    assert "Exchange rate" not in text and "ECB" not in text and "1,0840" not in text
    assert "EUR" not in text
    assert "922,51" not in text
    assert "850,00" in text  # 1000,00 less 15 % withholding, in dollars
    assert "TOTAL, USD" in text


def test_a_taxable_usd_invoice_at_zero_rate_still_has_the_euro_cuota_and_the_rate_line():
    text = _render(_usd_income(iva_rate=Decimal("0.00")))

    assert "VAT 0 %" in text
    assert "VAT amount, EUR" in text
    assert "Exchange rate" in text
    assert "VAT not applicable" not in text


def test_a_euro_invoice_is_unchanged_by_currencies():
    for income in (_income(), _income(currency="EUR"), _income(currency=None)):
        text = _render(income)

        assert "Price, EUR" in text and "Total, EUR" in text and "TOTAL, EUR" in text
        assert "Exchange rate" not in text and "VAT amount, EUR" not in text


def _norm(text: str) -> str:
    """Wrapping may break a line anywhere: compare with single spaces."""
    return " ".join(text.split())


def test_notes_keep_their_line_breaks_and_order():
    text = _render(_income(notes="first line\nsecond line\nthird line"))

    assert "Notes" in text
    assert text.index("first line") < text.index("second line") < text.index("third line")
    lines = [line.strip() for line in text.splitlines()]
    assert {"first line", "second line", "third line"} <= set(lines)


def test_notes_come_after_the_totals():
    text = _render(_income(notes="the legal mention"))

    assert text.index("TOTAL") < text.index("the legal mention")


def test_accented_names_render_exactly():
    text = _render(_income(client_name="Compañía Ibérica, Ç & Müller", client_address="Calle Ñandú 5, Cádiz"))

    assert "Compañía Ibérica, Ç & Müller" in text
    assert "Calle Ñandú 5, Cádiz" in text


def test_cyrillic_renders():
    text = _render(
        _income(client_name="ООО «Ромашка»", client_address="ул. Ленина, 1\nМосква"),
        _entity(name="Наталья Чернявская"),
    )

    assert "ООО «Ромашка»" in text
    assert "ул. Ленина, 1" in text
    assert "Москва" in text
    assert "Наталья Чернявская" in text


def test_a_script_the_font_lacks_does_not_fail():
    pdf = render_invoice(_income(client_name="株式会社 Example"), _entity())

    assert pdf.startswith(b"%PDF")


def test_rendering_does_not_modify_the_income_or_entity():
    income, entity = _income(), _entity()
    before = (income.base_amount, income.invoice_number, entity.name, entity.address)

    render_invoice(income, entity)

    assert (income.base_amount, income.invoice_number, entity.name, entity.address) == before


# --- the route (invoice-pdf: an income can be rendered as a PDF invoice) ---

INCOME = {
    "invoice_number": "260001",
    "issue_date": "2026-07-31",
    "client_name": "Acme GmbH",
    "client_address": "Hauptstraße 1\nBerlin",
    "base_amount": "855.00",
}


def _url(entity_id, income_id):
    return f"/api/v1/entities/{entity_id}/incomes/{income_id}/pdf"


def _create_income(client, headers, entity_id, **fields):
    response = client.post(f"/api/v1/entities/{entity_id}/incomes", json={**INCOME, **fields}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_owner_fetches_the_pdf(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create_income(client, headers, entity_id)

    response = client.get(_url(entity_id, income_id), headers=headers)

    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["content-disposition"] == 'inline; filename="invoice-260001.pdf"'
    text = _text(response.content)
    assert "260001" in text
    assert "Acme GmbH" in text
    assert "Hauptstraße 1" in text


def test_the_filename_is_safe_whatever_the_number(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create_income(client, headers, entity_id, invoice_number='A/17 "x"é')

    response = client.get(_url(entity_id, income_id), headers=headers)

    assert response.status_code == 200
    assert response.headers["content-disposition"] == 'inline; filename="invoice-A-17-x.pdf"'


def test_an_income_reached_through_another_entity_is_404_even_if_both_are_owned(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    income_id = _create_income(client, headers, entity_id)

    assert client.get(_url(other_entity_id, income_id), headers=headers).status_code == 404


def test_another_users_entity_and_a_missing_income_are_both_404(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create_income(client, headers, entity_id)
    other_headers = auth_headers(client, email="other@example.com")

    assert client.get(_url(entity_id, income_id), headers=other_headers).status_code == 404
    assert client.get(_url(entity_id, "00000000-0000-0000-0000-000000000000"), headers=headers).status_code == 404


def test_the_pdf_needs_a_token(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create_income(client, headers, entity_id)

    assert client.get(_url(entity_id, income_id)).status_code == 401


def test_rendering_changes_nothing_stored(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create_income(client, headers, entity_id)
    base = f"/api/v1/entities/{entity_id}"
    before = (
        client.get(f"{base}/incomes/{income_id}", headers=headers).json(),
        client.get(base, headers=headers).json(),
        client.get(f"{base}/reports/modelo-303", params={"year": 2026, "quarter": 3}, headers=headers).json(),
    )

    client.get(_url(entity_id, income_id), headers=headers)

    after = (
        client.get(f"{base}/incomes/{income_id}", headers=headers).json(),
        client.get(base, headers=headers).json(),
        client.get(f"{base}/reports/modelo-303", params={"year": 2026, "quarter": 3}, headers=headers).json(),
    )
    assert after == before
    assert after[0]["issued_at"] is None


def test_the_issuer_block_is_current_but_the_client_block_is_what_was_saved(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    contact = client.post(
        f"/api/v1/entities/{entity_id}/contacts",
        json={"name": "Acme GmbH", "address": "Hauptstraße 1\nBerlin"},
        headers=headers,
    ).json()
    income_id = _create_income(client, headers, entity_id, contact_id=contact["id"])
    first = _text(client.get(_url(entity_id, income_id), headers=headers).content)

    client.patch(f"/api/v1/entities/{entity_id}", json={"address": "Calle Nueva 9\nSevilla"}, headers=headers)
    client.patch(
        f"/api/v1/entities/{entity_id}/contacts/{contact['id']}",
        json={"name": "Renamed AG", "address": "Elsewhere 2"},
        headers=headers,
    )
    second = _text(client.get(_url(entity_id, income_id), headers=headers).content)

    assert "Calle Nueva 9" not in first
    assert "Calle Nueva 9" in second
    assert "Sevilla" in second
    for text in (first, second):
        assert "Acme GmbH" in text
        assert "Hauptstraße 1" in text
        assert "Renamed AG" not in text
        assert "Elsewhere 2" not in text


def test_editing_or_deleting_an_account_does_not_change_a_rendered_invoice(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    account = client.post(
        f"/api/v1/entities/{entity_id}/bank-accounts", json={"iban": "ES9121000418450200051332"}, headers=headers
    ).json()
    income_id = _create_income(client, headers, entity_id, payment_iban=account["iban"])
    first = _text(client.get(_url(entity_id, income_id), headers=headers).content)
    account_url = f"/api/v1/entities/{entity_id}/bank-accounts/{account['id']}"

    client.patch(account_url, json={"iban": "DE89370400440532013000", "label": "Otra"}, headers=headers)
    edited = _text(client.get(_url(entity_id, income_id), headers=headers).content)
    client.delete(account_url, headers=headers)
    deleted = _text(client.get(_url(entity_id, income_id), headers=headers).content)

    assert "ES91 2100 0418 4502 0005 1332" in first
    for text in (edited, deleted):
        assert "ES91 2100 0418 4502 0005 1332" in text
        assert "DE89" not in text


def test_an_income_without_a_payment_iban_has_no_payment_section_though_the_entity_has_accounts(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    client.post(
        f"/api/v1/entities/{entity_id}/bank-accounts", json={"iban": "ES9121000418450200051332"}, headers=headers
    )
    income_id = _create_income(client, headers, entity_id)

    text = _text(client.get(_url(entity_id, income_id), headers=headers).content)

    assert "Payment" not in text
    assert "IBAN" not in text
