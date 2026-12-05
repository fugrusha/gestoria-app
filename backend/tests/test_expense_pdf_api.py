"""POST /entities/{id}/expenses/import-pdf over HTTP: the draft, the refusals, tenancy, contacto matching, and the
promises that nothing is stored, logged or sent anywhere."""

import socket

import httpx
import pytest

from app.core.expense_pdf import MAX_BYTES, MAX_PAGES, DraftDocumentKind
from app.services.expense_pdf import registry
from app.services.expense_pdf.model import FieldValue, ParsedDocument
from tests.expense_pdf_helpers import encrypted_pdf, image_only_pdf, make_pdf
from tests.helpers import auth_headers, create_entity

ENTITY_NIF = "12345678Z"
SELLER_TAX_ID = "B12345674"

INVOICE = [
    "Invoice number: ZQX-7731",
    "Invoice date: 22/10/2026",
    "Seller NIF: ES B12345674",
    "Customer NIF: 12345678Z",
    "Base imponible 100,00 €",
    "IVA 21% 21,00 €",
    "Total 121,00 €",
]
ZERO_IVA_INVOICE = [line.replace("IVA 21% 21,00 €", "IVA 0% 0,00 €").replace("Total 121,00 €", "Total 100,00 €") for line in INVOICE]


def _url(entity_id):
    return f"/api/v1/entities/{entity_id}/expenses/import-pdf"


def _upload(client, headers, entity_id, content, name="invoice.pdf", content_type="application/pdf"):
    return client.post(_url(entity_id), files={"file": (name, content, content_type)}, headers=headers)


@pytest.fixture
def setup(client):
    headers = auth_headers(client)
    return headers, create_entity(client, headers, nif=ENTITY_NIF)


def _counts(client, headers, entity_id):
    base = f"/api/v1/entities/{entity_id}"
    return tuple(len(client.get(f"{base}/{kind}", headers=headers).json()) for kind in ("expenses", "contacts", "assets"))


def _contact(client, headers, entity_id, **fields):
    response = client.post(
        f"/api/v1/entities/{entity_id}/contacts", json={"name": "Acme Widgets", **fields}, headers=headers
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_the_owner_gets_a_draft_and_nothing_is_stored(client, setup):
    headers, entity = setup
    before = _counts(client, headers, entity)
    response = _upload(client, headers, entity, make_pdf(INVOICE))
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["recognized"] == "generic"
    assert body["document_kind"] == "invoice"
    values, fields = body["values"], body["fields"]
    assert values["invoice_number"] == "ZQX-7731"
    assert values["expense_date"] == "2026-10-22"
    assert values["provider_tax_id"] == "ESB12345674"
    assert values["currency"] == "EUR"
    assert (values["base_amount"], values["iva_rate"]) == ("100.00", "21.00")
    assert values["original_amount"] is None
    assert fields["invoice_number"] == {"state": "found", "code": None}
    assert fields["invoice_type"]["state"] == "suggested" and values["invoice_type"] == "F1"
    for name in ("category", "deductible_percentage", "provider_name", "description", "contact_id", "operation_type"):
        assert fields[name]["state"] == "missing" and values[name] is None
    assert body["warnings"] == []
    assert set(fields) == set(values)
    assert _counts(client, headers, entity) == before == (0, 0, 0)


def test_the_entitys_own_id_is_never_the_providers(client, setup):
    headers, entity = setup
    body = _upload(client, headers, entity, make_pdf(["Customer NIF: ES 12345678-Z", "Total 10,00 €"])).json()
    assert body["values"]["provider_tax_id"] is None
    assert body["fields"]["provider_tax_id"]["state"] == "missing"


def test_a_total_only_document_has_no_base_and_names_the_total(client, setup):
    headers, entity = setup
    body = _upload(client, headers, entity, make_pdf(["Total 119,35 €"])).json()
    assert body["values"]["base_amount"] is None
    assert body["fields"]["base_amount"] == {"state": "missing", "code": "total_only"}
    [warning] = body["warnings"]
    assert warning["code"] == "total_only" and "119.35" in warning["message"] and warning["fields"] == ["base_amount"]
    assert (warning["total"], warning["currency"]) == ("119.35", "EUR")


def test_a_usd_invoice_returns_the_original_amount_and_no_euro_figure(client, setup):
    headers, entity = setup
    body = _upload(client, headers, entity, make_pdf(["Subtotal $20.00", "Tax 0% $0.00", "Total $20.00"])).json()
    assert body["values"]["currency"] == "USD"
    assert body["values"]["original_amount"] == "20.00"
    assert body["values"]["base_amount"] is None
    assert "exchange_rate" not in body["values"] and "asset" not in body["values"]


def test_a_document_with_nothing_readable_is_unknown_with_every_field_missing(client, setup):
    headers, entity = setup
    body = _upload(client, headers, entity, make_pdf(["Dear customer, thank you for your visit."])).json()
    assert body["document_kind"] == "unknown"
    assert {mark["state"] for mark in body["fields"].values()} == {"missing"}


# --- refusals ------------------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("content", "status", "code"),
    [
        (b"hello, I am text", 422, "not_a_pdf"),
        (make_pdf(["Hello"], pages=MAX_PAGES + 1), 422, "too_many_pages"),
        (image_only_pdf(), 422, "no_text"),
        (encrypted_pdf(make_pdf(["Hello"])), 422, "unreadable"),
        (make_pdf(["Hello"])[:-300], 422, "unreadable"),
        (b"%PDF-" + b"0" * (MAX_BYTES + 10), 413, "too_large"),
    ],
    ids=["not-a-pdf", "too-many-pages", "scan", "encrypted", "truncated", "too-large"],
)
def test_refusals_have_a_stable_code_and_message(client, setup, content, status, code):
    headers, entity = setup
    response = _upload(client, headers, entity, content)
    assert response.status_code == status
    detail = response.json()["detail"]
    assert detail["code"] == code
    assert isinstance(detail["message"], str) and detail["message"]
    assert _counts(client, headers, entity) == (0, 0, 0)


def test_the_content_decides_not_the_name_or_declared_type(client, setup):
    headers, entity = setup
    assert _upload(client, headers, entity, b"plain text", name="invoice.pdf").json()["detail"]["code"] == "not_a_pdf"
    ok = _upload(client, headers, entity, make_pdf(INVOICE), name="notes.txt", content_type="text/plain")
    assert ok.status_code == 200


def test_a_file_exactly_at_the_limit_is_not_too_large(client, setup):
    headers, entity = setup
    response = _upload(client, headers, entity, b"%PDF-" + b"0" * (MAX_BYTES - 5))
    assert response.status_code == 422 and response.json()["detail"]["code"] == "unreadable"


def test_no_file_is_a_validation_error_not_a_500(client, setup):
    headers, entity = setup
    assert client.post(_url(entity), headers=headers).status_code == 422


# --- tenancy -------------------------------------------------------------------------------------------------------


def test_another_users_entity_and_an_unknown_one_are_both_404(client, setup):
    _, entity = setup
    other = auth_headers(client, email="other@example.com")
    foreign = _upload(client, other, entity, make_pdf(INVOICE))
    unknown = _upload(client, other, "00000000-0000-0000-0000-000000000000", make_pdf(INVOICE))
    assert foreign.status_code == unknown.status_code == 404
    assert foreign.json() == unknown.json()


def test_no_token_is_401(client, setup):
    _, entity = setup
    response = client.post(_url(entity), files={"file": ("a.pdf", make_pdf(INVOICE), "application/pdf")})
    assert response.status_code == 401


# --- contacto matching -----------------------------------------------------------------------------------------------


def test_a_contacto_matched_by_tax_id_supplies_its_defaults_as_suggested(client, setup):
    headers, entity = setup
    contact = _contact(
        client, headers, entity, tax_id="b-123.456 74", default_category="629", default_deductible_percentage="50",
        default_description="Hosting", default_operation_type="taxable", default_iva_rate="10",
    )
    body = _upload(client, headers, entity, make_pdf(INVOICE)).json()
    values, fields = body["values"], body["fields"]
    assert values["contact_id"] == contact["id"] and fields["contact_id"]["state"] == "suggested"
    assert (values["category"], fields["category"]["state"]) == ("629", "suggested")
    assert (values["deductible_percentage"], fields["deductible_percentage"]["state"]) == ("50.00", "suggested")
    assert (values["description"], values["operation_type"]) == ("Hosting", "taxable")
    assert fields["description"]["state"] == fields["operation_type"]["state"] == "suggested"
    # The document's own IVA 21 beats the contacto's 10.
    assert (values["iva_rate"], fields["iva_rate"]["state"]) == ("21.00", "found")
    # The provider's name is not taken from the contacto, and the draft is still unsaved.
    assert values["provider_name"] is None
    assert _counts(client, headers, entity)[0] == 0


def test_the_documents_iva_zero_beats_the_contactos_21(client, setup):
    headers, entity = setup
    _contact(client, headers, entity, tax_id=SELLER_TAX_ID, default_iva_rate="21", default_category="629")
    body = _upload(client, headers, entity, make_pdf(ZERO_IVA_INVOICE)).json()
    assert body["values"]["iva_rate"] == "0.00"
    assert body["fields"]["iva_rate"] == {"state": "found", "code": None}
    assert body["values"]["category"] == "629"


def test_the_contacto_default_fills_an_iva_rate_the_document_does_not_print(client, setup):
    headers, entity = setup
    _contact(client, headers, entity, tax_id=SELLER_TAX_ID, default_iva_rate="21")
    body = _upload(client, headers, entity, make_pdf(["Seller NIF: B12345674", "Total 50,00 €"])).json()
    assert (body["values"]["iva_rate"], body["fields"]["iva_rate"]["state"]) == ("21.00", "suggested")


def test_two_matching_contactos_link_none_and_apply_no_default(client, setup):
    headers, entity = setup
    _contact(client, headers, entity, name="One", tax_id=SELLER_TAX_ID, default_category="629")
    _contact(client, headers, entity, name="Two", tax_id="ES B12345674", default_category="621")
    body = _upload(client, headers, entity, make_pdf(INVOICE)).json()
    assert body["values"]["contact_id"] is None and body["values"]["category"] is None
    assert body["fields"]["category"]["state"] == "missing"


def test_another_entitys_contacto_never_matches_even_the_same_users(client, setup):
    headers, entity = setup
    second = create_entity(client, headers, name="Otra actividad", nif="87654321X")
    _contact(client, headers, second, tax_id=SELLER_TAX_ID, default_category="629")
    body = _upload(client, headers, entity, make_pdf(INVOICE)).json()
    assert body["values"]["contact_id"] is None and body["values"]["category"] is None
    other_user = auth_headers(client, email="other@example.com")
    foreign = create_entity(client, other_user, name="Ajena", nif="11111111H")
    _contact(client, other_user, foreign, tax_id=SELLER_TAX_ID, default_category="629")
    assert _upload(client, headers, entity, make_pdf(INVOICE)).json()["values"]["category"] is None


class _FixedName:
    """A stand-in for a later notice recognizer: no tax id on the document, a fixed provider name and a suggested IVA 0."""

    id = "fixed-name"

    def matches(self, text, context):
        return "FIXEDDOC" in text

    def parse(self, text, context):
        from decimal import Decimal

        from app.core.expense_pdf import DraftFieldState

        return ParsedDocument(
            self.id,
            DraftDocumentKind.NOTICE,
            {"iva_rate": FieldValue(Decimal("0.00"), DraftFieldState.SUGGESTED)},
            [],
            {"provider_name": "Fixed Provider SA", "provider_country": "ES"},
        )


def test_a_fixed_name_matches_a_contacto_case_insensitively_and_beats_the_recognizers_suggestion(
    client, setup, monkeypatch
):
    monkeypatch.setattr(registry, "NOTICE_RECOGNIZERS", [_FixedName()])
    headers, entity = setup
    contact = _contact(client, headers, entity, name="fixed PROVIDER sa", default_category="642", default_iva_rate="21")
    body = _upload(client, headers, entity, make_pdf(["FIXEDDOC"])).json()
    assert body["recognized"] == "fixed-name" and body["document_kind"] == "notice"
    assert body["values"]["contact_id"] == contact["id"]
    assert (body["values"]["category"], body["fields"]["category"]["state"]) == ("642", "suggested")
    # contacto default over the recognizer's suggestion; the recognizer's constants fill what is left.
    assert body["values"]["iva_rate"] == "21.00"
    assert (body["values"]["provider_name"], body["fields"]["provider_name"]["state"]) == ("Fixed Provider SA", "suggested")
    assert body["values"]["provider_country"] == "ES"


def test_a_recognizer_never_fills_category_or_deductible_percentage_without_a_contacto(client, setup, monkeypatch):
    class Greedy(_FixedName):
        def parse(self, text, context):
            document = super().parse(text, context)
            document.values["category"] = FieldValue("629")
            document.values["deductible_percentage"] = FieldValue("100")
            document.constants["category"] = "629"
            return document

    monkeypatch.setattr(registry, "NOTICE_RECOGNIZERS", [Greedy()])
    headers, entity = setup
    body = _upload(client, headers, entity, make_pdf(["FIXEDDOC"])).json()
    assert body["values"]["category"] is None and body["values"]["deductible_percentage"] is None
    assert body["fields"]["category"]["state"] == body["fields"]["deductible_percentage"]["state"] == "missing"


def test_an_issued_invoice_document_has_every_field_missing_and_no_contacto_match(client, setup, monkeypatch):
    class Issued(_FixedName):
        def parse(self, text, context):
            from app.core.expense_pdf import DraftWarningCode
            from app.services.expense_pdf.model import ParsedWarning

            return ParsedDocument(
                self.id, DraftDocumentKind.ISSUED_INVOICE, {"provider_tax_id": FieldValue(SELLER_TAX_ID)},
                [ParsedWarning(DraftWarningCode.ISSUED_INVOICE, "An invoice you issued.")],
                {"provider_name": "Fixed Provider SA"},
            )

    monkeypatch.setattr(registry, "ISSUED_INVOICE_DETECTORS", [Issued()])
    headers, entity = setup
    _contact(client, headers, entity, tax_id=SELLER_TAX_ID, default_category="629")
    body = _upload(client, headers, entity, make_pdf(["FIXEDDOC"])).json()
    assert body["document_kind"] == "issued_invoice"
    assert all(value is None for value in body["values"].values())
    assert {mark["state"] for mark in body["fields"].values()} == {"missing"}
    assert [w["code"] for w in body["warnings"]] == ["issued_invoice"]


# --- promises ----------------------------------------------------------------------------------------------------


def test_the_call_succeeds_with_every_outbound_connection_blocked(client, setup, monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError("outbound network call")

    monkeypatch.setattr(socket.socket, "connect", refuse)
    monkeypatch.setattr(socket, "create_connection", refuse)
    monkeypatch.setattr(socket, "getaddrinfo", refuse)
    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", refuse)
    monkeypatch.setattr(httpx.AsyncHTTPTransport, "handle_async_request", refuse)
    headers, entity = setup
    response = _upload(client, headers, entity, make_pdf(INVOICE))
    assert response.status_code == 200 and response.json()["values"]["invoice_number"] == "ZQX-7731"


def test_nothing_the_document_says_reaches_a_log(client, setup, caplog):
    headers, entity = setup
    _contact(client, headers, entity, tax_id=SELLER_TAX_ID, default_category="629")
    with caplog.at_level("DEBUG"):
        for content in (make_pdf(INVOICE), make_pdf(["ZQX-7731 mystery text"] * 2, pages=MAX_PAGES + 1), b"ZQX-7731"):
            _upload(client, headers, entity, content)
    for secret in ("ZQX-7731", "B12345674", "22/10/2026", "121,00", "100,00", "mystery"):
        assert secret not in caplog.text


def test_the_route_is_declared_before_the_expense_id_routes(client, setup):
    # A GET cannot show it (Starlette prefers the one full match, `GET /expenses/{expense_id}`, whose id validation
    # answers 422 wherever the importer is declared), so the order is read off the routes, and a POST proves the
    # importer, not an `{expense_id}` route, answers the path.
    headers, entity = setup
    paths = list(client.app.openapi()["paths"])  # in route declaration order
    importer = next(i for i, path in enumerate(paths) if path.endswith("/expenses/import-pdf"))
    first_id_route = next(i for i, path in enumerate(paths) if path.endswith("/expenses/{expense_id}"))
    assert importer < first_id_route
    response = _upload(client, headers, entity, make_pdf(INVOICE))
    assert response.status_code == 200 and response.json()["recognized"] == "generic"
