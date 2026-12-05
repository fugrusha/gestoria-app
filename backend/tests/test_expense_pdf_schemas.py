"""The draft schemas: an all-missing draft validates, enums are closed, control characters never come out, and
`openapi.json` carries the enums and the typed error body."""

import pytest
from pydantic import ValidationError

from app.core.expense_pdf import DRAFT_FIELDS
from app.schemas.expense_import import (
    DraftFieldMark,
    DraftWarning,
    ExpenseDraft,
    ExpenseDraftFields,
    ExpenseDraftValues,
    ExpenseImportRejected,
)

MISSING = {name: {"state": "missing"} for name in DRAFT_FIELDS}


def test_a_draft_with_every_field_missing_validates():
    draft = ExpenseDraft.model_validate(
        {"recognized": None, "document_kind": "unknown", "values": {}, "fields": MISSING, "warnings": []}
    )
    assert draft.values.model_dump(exclude_none=True) == {}
    assert all(getattr(draft.fields, name).state == "missing" for name in DRAFT_FIELDS)


def test_the_marks_cover_exactly_the_draft_fields_and_the_values_the_create_fields():
    assert set(ExpenseDraftFields.model_fields) == set(DRAFT_FIELDS)
    assert set(ExpenseDraftValues.model_fields) == set(DRAFT_FIELDS)
    assert not {"asset", "exchange_rate", "exchange_rate_date", "exchange_rate_source"} & set(DRAFT_FIELDS)


def test_a_field_missing_from_the_map_is_refused():
    fields = dict(MISSING)
    del fields["category"]
    with pytest.raises(ValidationError):
        ExpenseDraft.model_validate({"document_kind": "unknown", "values": {}, "fields": fields})


@pytest.mark.parametrize(
    "build",
    [
        lambda: DraftFieldMark(state="maybe"),
        lambda: DraftFieldMark(state="found", code="made_up"),
        lambda: DraftWarning(code="made_up", message="x"),
        lambda: ExpenseDraft.model_validate({"document_kind": "receipt", "values": {}, "fields": MISSING}),
        lambda: ExpenseDraftValues(category="999"),
        lambda: ExpenseDraftValues(currency="GBP"),
        lambda: ExpenseDraftValues(provider_country="spain"),
        lambda: ExpenseImportRejected.model_validate({"detail": {"code": "teapot", "message": "x"}}),
    ],
)
def test_a_value_outside_the_enums_is_refused(build):
    with pytest.raises(ValidationError):
        build()


def test_control_characters_are_stripped_from_text_values():
    values = ExpenseDraftValues(provider_name="A\x00cme\x01", invoice_number="N\x1b1", description="a\nb\x7f")
    assert (values.provider_name, values.invoice_number, values.description) == ("Acme", "N1", "a\nb")


def test_money_serialises_as_a_decimal_string():
    values = ExpenseDraftValues(original_amount="20.00", iva_rate="0.00")
    assert values.model_dump(mode="json")["original_amount"] == "20.00"
    assert values.model_dump(mode="json")["iva_rate"] == "0.00"


def test_a_warning_total_serialises_as_a_decimal_string_and_defaults_to_null():
    assert DraftWarning(code="total_only", message="x", total="20.00", currency="USD").model_dump(mode="json")[
        "total"
    ] == "20.00"
    plain = DraftWarning(code="issued_invoice", message="x")
    assert (plain.total, plain.currency) == (None, None)


def test_openapi_lists_the_enums_and_the_typed_error_body(client):
    spec = client.get("/openapi.json").json()
    schemas = spec["components"]["schemas"]
    assert schemas["DraftFieldState"]["enum"] == ["found", "suggested", "missing", "warning"]
    assert schemas["DraftDocumentKind"]["enum"] == ["invoice", "notice", "issued_invoice", "unknown"]
    assert schemas["DraftWarningCode"]["enum"] == [
        "amounts_do_not_add_up", "issued_invoice", "not_an_invoice", "unsupported_currency", "ambiguous_amount",
        "total_only",
    ]
    assert schemas["ExpensePdfErrorCode"]["enum"] == ["not_a_pdf", "too_large", "too_many_pages", "no_text", "unreadable"]
    assert schemas["ExpenseImportRejected"]["properties"]["detail"]["$ref"].endswith("/ExpenseImportErrorDetail")

    operation = spec["paths"]["/api/v1/entities/{entity_id}/expenses/import-pdf"]["post"]
    ok = operation["responses"]["200"]["content"]["application/json"]["schema"]["$ref"]
    assert ok.endswith("/ExpenseDraft")
    for code in ("413", "422"):
        assert operation["responses"][code]["content"]["application/json"]["schema"]["$ref"].endswith(
            "/ExpenseImportRejected"
        )
    body = schemas[operation["requestBody"]["content"]["multipart/form-data"]["schema"]["$ref"].rsplit("/", 1)[1]]
    assert body["properties"]["file"]["format"] == "binary"
    warning = schemas["DraftWarning"]
    assert set(warning["properties"]) == {"code", "message", "fields", "total", "currency"}
    assert set(warning["required"]) == {"code", "message"}
    assert {"type": "string"} in warning["properties"]["total"]["anyOf"]
    assert warning["properties"]["total"]["anyOf"][-1] == {"type": "null"}
    assert warning["properties"]["currency"]["anyOf"] == [{"type": "string"}, {"type": "null"}]
    assert set(schemas["ExpenseDraftFields"]["required"]) == set(DRAFT_FIELDS)
    assert schemas["ExpenseDraftValues"]["properties"]["original_amount"]["anyOf"][0] == {"type": "string"}
