from datetime import UTC, datetime, timedelta

import pytest

from tests.helpers import auth_headers, create_entity

INCOME = {
    "invoice_number": "2026-001",
    "issue_date": "2026-02-01",
    "client_name": "Acme Corp",
    "base_amount": "1000.00",
}


def _url(entity_id, suffix=""):
    return f"/api/v1/entities/{entity_id}/incomes{suffix}"


def test_create_returns_computed_amounts(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = client.post(_url(entity_id), json=INCOME, headers=headers)

    assert response.status_code == 201
    body = response.json()
    assert body["entity_id"] == entity_id
    assert body["iva_amount"] == "210.00"
    assert body["irpf_withholding_amount"] == "150.00"
    assert body["total_amount"] == "1060.00"


def test_list_orders_by_issue_date_and_scopes_to_entity(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    client.post(_url(entity_id), json={**INCOME, "issue_date": "2026-03-01", "invoice_number": "B"}, headers=headers)
    client.post(_url(entity_id), json={**INCOME, "issue_date": "2026-01-01", "invoice_number": "A"}, headers=headers)
    client.post(_url(other_entity_id), json=INCOME, headers=headers)

    response = client.get(_url(entity_id), headers=headers)

    assert [income["invoice_number"] for income in response.json()] == ["A", "B"]


def test_read_single_income(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = client.post(_url(entity_id), json=INCOME, headers=headers).json()["id"]

    response = client.get(_url(entity_id, f"/{income_id}"), headers=headers)

    assert response.status_code == 200
    assert response.json()["id"] == income_id


def test_patch_changes_only_given_field_and_recomputes(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = client.post(_url(entity_id), json=INCOME, headers=headers).json()["id"]

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"base_amount": "2000.00"}, headers=headers)

    body = response.json()
    assert body["base_amount"] == "2000.00"
    assert body["client_name"] == "Acme Corp"
    assert body["iva_amount"] == "420.00"


def test_delete_then_404(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = client.post(_url(entity_id), json=INCOME, headers=headers).json()["id"]

    delete_response = client.delete(_url(entity_id, f"/{income_id}"), headers=headers)

    assert delete_response.status_code == 204
    assert client.get(_url(entity_id, f"/{income_id}"), headers=headers).status_code == 404
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_requires_authentication(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert client.get(_url(entity_id)).status_code == 401
    assert client.post(_url(entity_id), json=INCOME).status_code == 401


# --- client country (ledger-entries: client country and VAT prefix) ---


def _create(client, headers, entity_id, **fields):
    return client.post(_url(entity_id), json={**INCOME, **fields}, headers=headers)


def _stored(client, headers, entity_id, income_id):
    return client.get(_url(entity_id, f"/{income_id}"), headers=headers).json()


def test_client_country_is_stored_and_returned(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789")

    assert response.status_code == 201
    assert response.json()["client_country"] == "DE"


def test_client_country_is_optional(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id)

    assert response.status_code == 201
    assert response.json()["client_country"] is None


def test_client_country_can_be_cleared_with_null(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="US").json()["id"]

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"client_country": None}, headers=headers)

    assert response.status_code == 200
    assert response.json()["client_country"] is None
    assert _stored(client, headers, entity_id, income_id)["client_country"] is None


@pytest.mark.parametrize("country", ["de", "DEU", "1A", "D", "", " D", "DE "])
def test_malformed_client_country_is_rejected(client, country):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, client_country=country)

    assert response.status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_malformed_client_country_is_rejected_on_patch(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE").json()["id"]

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"client_country": "deu"}, headers=headers)

    assert response.status_code == 422
    assert _stored(client, headers, entity_id, income_id)["client_country"] == "DE"


def test_matching_vat_prefix_is_accepted(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert _create(client, headers, entity_id, client_country="FR", client_tax_id="FR12345678901").status_code == 201


def test_greek_vat_prefix_is_el_not_gr(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert _create(client, headers, entity_id, client_country="GR", client_tax_id="EL123456789").status_code == 201
    assert (
        _create(client, headers, entity_id, invoice_number="2", client_country="GR", client_tax_id="GR123456789").status_code
        == 422
    )


def test_mismatching_vat_prefix_is_rejected(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, client_country="DE", client_tax_id="FR12345678901")

    assert response.status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


def test_tax_id_without_a_prefix_is_kept_as_given(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, client_country="DE", client_tax_id="123456789")

    assert response.status_code == 201
    assert response.json()["client_tax_id"] == "123456789"


def test_eu_client_without_tax_id_is_accepted(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert _create(client, headers, entity_id, client_country="DE").status_code == 201


@pytest.mark.parametrize("country", ["US", "ES", "GB"])
def test_other_countries_are_not_checked(client, country):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert _create(client, headers, entity_id, client_country=country, client_tax_id="FR12345678901").status_code == 201


def test_patching_only_the_country_is_judged_against_the_stored_tax_id(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789").json()["id"]

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"client_country": "FR"}, headers=headers)

    assert response.status_code == 422
    stored = _stored(client, headers, entity_id, income_id)
    assert (stored["client_country"], stored["client_tax_id"]) == ("DE", "DE123456789")


def test_patching_only_the_tax_id_is_judged_against_the_stored_country(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789").json()["id"]

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"client_tax_id": "FR12345678901"}, headers=headers)

    assert response.status_code == 422
    assert _stored(client, headers, entity_id, income_id)["client_tax_id"] == "DE123456789"


def test_patching_country_and_tax_id_together_succeeds(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789").json()["id"]

    response = client.patch(
        _url(entity_id, f"/{income_id}"),
        json={"client_country": "FR", "client_tax_id": "FR12345678901"},
        headers=headers,
    )

    assert response.status_code == 200
    assert (response.json()["client_country"], response.json()["client_tax_id"]) == ("FR", "FR12345678901")


def test_clearing_the_country_lifts_the_prefix_check(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789").json()["id"]

    response = client.patch(
        _url(entity_id, f"/{income_id}"), json={"client_country": None, "client_tax_id": "FR1"}, headers=headers
    )

    assert response.status_code == 200


# --- invoice numbers (invoice-numbering) ---


def _next_number(client, headers, entity_id, issue_date="2026-02-01"):
    return client.get(_url(entity_id, "/next-number"), params={"issue_date": issue_date}, headers=headers)


def _numbers(client, headers, entity_id):
    return sorted(income["invoice_number"] for income in client.get(_url(entity_id), headers=headers).json())


def test_own_number_of_any_shape_is_accepted(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, invoice_number="A-17")

    assert response.status_code == 201
    assert response.json()["invoice_number"] == "A-17"


def test_missing_number_is_rejected_and_nothing_is_stored(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    payload = {key: value for key, value in INCOME.items() if key != "invoice_number"}

    response = client.post(_url(entity_id), json=payload, headers=headers)

    assert response.status_code == 422
    assert client.get(_url(entity_id), headers=headers).json() == []


@pytest.mark.parametrize("number", ["", "   ", "\t\n"])
def test_blank_number_is_rejected_on_create_and_update(client, number):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id).json()["id"]

    created = _create(client, headers, entity_id, invoice_number=number)
    patched = client.patch(_url(entity_id, f"/{income_id}"), json={"invoice_number": number}, headers=headers)

    assert created.status_code == 422
    assert patched.status_code == 422
    assert _numbers(client, headers, entity_id) == ["2026-001"]


def test_null_number_is_rejected_on_update(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id).json()["id"]

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"invoice_number": None}, headers=headers)

    assert response.status_code == 422
    assert _stored(client, headers, entity_id, income_id)["invoice_number"] == "2026-001"


def test_duplicate_number_on_create_is_409(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    _create(client, headers, entity_id, invoice_number="260001")

    response = _create(client, headers, entity_id, invoice_number="260001")

    assert response.status_code == 409
    assert _numbers(client, headers, entity_id) == ["260001"]


def test_duplicate_number_on_update_is_409_and_keeps_the_old_number(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    _create(client, headers, entity_id, invoice_number="260001")
    income_id = _create(client, headers, entity_id, invoice_number="260002").json()["id"]

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"invoice_number": "260001"}, headers=headers)

    assert response.status_code == 409
    assert _stored(client, headers, entity_id, income_id)["invoice_number"] == "260002"


def test_an_income_may_keep_its_own_number_on_update(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, invoice_number="260001").json()["id"]

    response = client.patch(
        _url(entity_id, f"/{income_id}"), json={"invoice_number": "260001", "base_amount": "5.00"}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["base_amount"] == "5.00"


def test_whitespace_does_not_make_a_number_different(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    _create(client, headers, entity_id, invoice_number="260001")

    duplicate = _create(client, headers, entity_id, invoice_number="260001 ")
    stored = _create(client, headers, entity_id, invoice_number="  260002  ")

    assert duplicate.status_code == 409
    assert stored.json()["invoice_number"] == "260002"
    assert _numbers(client, headers, entity_id) == ["260001", "260002"]


def test_the_same_number_is_fine_in_another_entity(client):
    headers = auth_headers(client)
    first = create_entity(client, headers)
    second = create_entity(client, headers, name="Otra", nif="87654321X")

    assert _create(client, headers, first, invoice_number="260001").status_code == 201
    assert _create(client, headers, second, invoice_number="260001").status_code == 201


def test_numbers_differing_only_in_case_are_different(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert _create(client, headers, entity_id, invoice_number="A-17").status_code == 201
    assert _create(client, headers, entity_id, invoice_number="a-17").status_code == 201


def test_a_deleted_number_can_be_used_again(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, invoice_number="260004").json()["id"]
    client.delete(_url(entity_id, f"/{income_id}"), headers=headers)

    assert _create(client, headers, entity_id, invoice_number="260004").status_code == 201


def test_two_simultaneous_creates_leave_one_income_and_a_409(client, monkeypatch):
    """Both requests pass the pre-check before either commits; only the unique constraint is left to decide."""
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    monkeypatch.setattr("app.api.v1.endpoints.incomes._ensure_number_free", lambda *args, **kwargs: None)

    first = _create(client, headers, entity_id, invoice_number="260001")
    second = _create(client, headers, entity_id, invoice_number="260001")

    assert (first.status_code, second.status_code) == (201, 409)
    assert _numbers(client, headers, entity_id) == ["260001"]


def test_the_constraint_also_decides_an_update_that_passed_the_pre_check(client, monkeypatch):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    _create(client, headers, entity_id, invoice_number="260001")
    income_id = _create(client, headers, entity_id, invoice_number="260002").json()["id"]
    monkeypatch.setattr("app.api.v1.endpoints.incomes._ensure_number_free", lambda *args, **kwargs: None)

    response = client.patch(_url(entity_id, f"/{income_id}"), json={"invoice_number": "260001"}, headers=headers)

    assert response.status_code == 409
    assert _stored(client, headers, entity_id, income_id)["invoice_number"] == "260002"


# --- the suggested next number ---


def test_first_number_of_a_year(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _next_number(client, headers, entity_id)

    assert response.status_code == 200
    assert response.json() == {"invoice_number": "260001"}


def test_next_number_follows_the_highest(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    for number in ("260001", "260002", "260005"):
        _create(client, headers, entity_id, invoice_number=number)

    assert _next_number(client, headers, entity_id).json()["invoice_number"] == "260006"


def test_the_year_comes_from_the_issue_date(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    _create(client, headers, entity_id, invoice_number="260014")

    assert _next_number(client, headers, entity_id, "2027-01-02").json()["invoice_number"] == "270001"
    assert _next_number(client, headers, entity_id, "2026-12-31").json()["invoice_number"] == "260015"


def test_a_manually_chosen_high_number_moves_the_sequence(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    _create(client, headers, entity_id, invoice_number="260100")

    assert _next_number(client, headers, entity_id).json()["invoice_number"] == "260101"


def test_numbers_of_other_shapes_are_ignored(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    for number in ("2026-001", "A-17", "26001", "2600001", "26000A", "26٠٠٠٩"):
        _create(client, headers, entity_id, invoice_number=number)

    assert _next_number(client, headers, entity_id).json()["invoice_number"] == "260001"


def test_deleting_the_highest_number_makes_it_suggestible_again(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    ids = {number: _create(client, headers, entity_id, invoice_number=number).json()["id"] for number in ("260001", "260002", "260003")}

    client.delete(_url(entity_id, f"/{ids['260003']}"), headers=headers)

    assert _next_number(client, headers, entity_id).json()["invoice_number"] == "260003"


def test_a_gap_left_by_a_deleted_middle_number_is_not_refilled(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    ids = {number: _create(client, headers, entity_id, invoice_number=number).json()["id"] for number in ("260001", "260002", "260003")}

    client.delete(_url(entity_id, f"/{ids['260002']}"), headers=headers)

    assert _next_number(client, headers, entity_id).json()["invoice_number"] == "260004"


def test_other_entities_do_not_count_toward_the_suggestion(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    other_own = create_entity(client, headers, name="Otra", nif="87654321X")
    other_user_headers = auth_headers(client, email="other@example.com")
    other_user_entity = create_entity(client, other_user_headers)
    _create(client, headers, other_own, invoice_number="260009")
    _create(client, other_user_headers, other_user_entity, invoice_number="260009")

    assert _next_number(client, headers, entity_id).json()["invoice_number"] == "260001"


@pytest.mark.parametrize("params", [{}, {"issue_date": "not-a-date"}, {"issue_date": "2026-13-01"}, {"issue_date": ""}])
def test_next_number_needs_a_valid_date(client, params):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = client.get(_url(entity_id, "/next-number"), params=params, headers=headers)

    assert response.status_code == 422


def test_next_number_is_not_read_as_an_income_id(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    assert _next_number(client, headers, entity_id).status_code != 404


def test_next_number_of_another_users_entity_is_404_and_needs_a_token(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    other_headers = auth_headers(client, email="other@example.com")

    assert _next_number(client, other_headers, entity_id).status_code == 404
    assert client.get(_url(entity_id, "/next-number"), params={"issue_date": "2026-02-01"}).status_code == 401


# --- client address and notes (ledger-entries) ---


def _income_url(entity_id, income_id, suffix=""):
    return _url(entity_id, f"/{income_id}{suffix}")


def test_client_address_and_notes_are_stored_trimmed_with_their_line_breaks(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(
        client,
        headers,
        entity_id,
        client_address="  Street 1\nTown\nCountry  ",
        notes="\nFirst line\nSecond line ",
    )

    assert response.status_code == 201
    body = _stored(client, headers, entity_id, response.json()["id"])
    assert body["client_address"] == "Street 1\nTown\nCountry"
    assert body["notes"] == "First line\nSecond line"


def test_created_without_client_address_or_notes_both_are_empty(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    body = _create(client, headers, entity_id).json()

    assert body["client_address"] is None
    assert body["notes"] is None


def test_null_clears_client_address_or_notes_and_changes_nothing_else(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_address="Street 1", notes="A note").json()["id"]

    response = client.patch(_income_url(entity_id, income_id), json={"notes": None}, headers=headers)
    assert response.status_code == 200
    assert response.json()["notes"] is None
    assert response.json()["client_address"] == "Street 1"
    assert response.json()["client_name"] == "Acme Corp"

    response = client.patch(_income_url(entity_id, income_id), json={"client_address": None}, headers=headers)
    assert response.json()["client_address"] is None


def test_an_income_keeps_its_own_address_when_the_patch_leaves_it_out(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_address="Street 1", notes="A note").json()["id"]

    client.patch(_income_url(entity_id, income_id), json={"base_amount": "5.00"}, headers=headers)

    stored = _stored(client, headers, entity_id, income_id)
    assert (stored["client_address"], stored["notes"]) == ("Street 1", "A note")


def _all_reports(client, headers, entity_id):
    base = f"/api/v1/entities/{entity_id}/reports"
    reports = {}
    for name, params in (
        ("modelo-130", {"year": 2026, "quarter": 1}),
        ("modelo-303", {"year": 2026, "quarter": 1}),
        ("modelo-349", {"year": 2026, "quarter": 1}),
        ("modelo-390", {"year": 2026}),
    ):
        response = client.get(f"{base}/{name}", params=params, headers=headers)
        assert response.status_code == 200, response.text
        reports[name] = response.json()
    return reports


def test_client_address_and_notes_change_no_report_figure(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789").json()["id"]
    before = _all_reports(client, headers, entity_id)

    client.patch(
        _income_url(entity_id, income_id), json={"client_address": "Street 1", "notes": "Reverse charge"}, headers=headers
    )
    client.patch(_income_url(entity_id, income_id), json={"client_address": "Elsewhere 2", "notes": "Other"}, headers=headers)

    assert _all_reports(client, headers, entity_id) == before


# --- issued stamp (ledger-entries: an income can be marked as issued) ---


def _issue(client, headers, entity_id, income_id):
    return client.post(_income_url(entity_id, income_id, "/issue"), headers=headers)


def test_an_income_is_not_issued_by_default(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    body = _create(client, headers, entity_id).json()

    assert body["issued_at"] is None
    assert _stored(client, headers, entity_id, body["id"])["issued_at"] is None


def test_marking_as_issued_records_the_current_time(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id).json()["id"]
    before = datetime.now(UTC).replace(tzinfo=None) - timedelta(seconds=5)

    response = _issue(client, headers, entity_id, income_id)

    assert response.status_code == 200
    assert response.json()["id"] == income_id
    stamp = datetime.fromisoformat(response.json()["issued_at"]).replace(tzinfo=None)
    assert before <= stamp <= datetime.now(UTC).replace(tzinfo=None) + timedelta(seconds=5)
    assert _stored(client, headers, entity_id, income_id)["issued_at"] == response.json()["issued_at"]


def test_marking_again_keeps_the_first_stamp(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id).json()["id"]
    first = _issue(client, headers, entity_id, income_id).json()["issued_at"]

    second = _issue(client, headers, entity_id, income_id)

    assert second.status_code == 200
    assert second.json()["issued_at"] == first


def test_the_stamp_is_not_accepted_on_create_or_update(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    stamp = "2020-01-01T00:00:00Z"

    created = _create(client, headers, entity_id, issued_at=stamp)
    income_id = created.json()["id"]
    patched = client.patch(_income_url(entity_id, income_id), json={"issued_at": stamp}, headers=headers)

    assert created.status_code == 201
    assert created.json()["issued_at"] is None
    assert patched.status_code == 200
    assert patched.json()["issued_at"] is None

    first = _issue(client, headers, entity_id, income_id).json()["issued_at"]
    again = client.patch(_income_url(entity_id, income_id), json={"issued_at": stamp}, headers=headers)
    assert again.json()["issued_at"] == first


def test_there_is_no_route_that_clears_the_stamp(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id).json()["id"]
    _issue(client, headers, entity_id, income_id)

    for method in ("delete", "put"):
        assert getattr(client, method)(_income_url(entity_id, income_id, "/issue"), headers=headers).status_code == 405
    assert client.patch(_income_url(entity_id, income_id), json={"issued_at": None}, headers=headers).json()["issued_at"]


def test_an_issued_income_can_still_be_edited_and_keeps_its_stamp(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id).json()["id"]
    stamp = _issue(client, headers, entity_id, income_id).json()["issued_at"]

    response = client.patch(_income_url(entity_id, income_id), json={"base_amount": "2000.00"}, headers=headers)

    assert response.status_code == 200
    assert response.json()["base_amount"] == "2000.00"
    assert response.json()["issued_at"] == stamp


def test_issuing_through_another_entity_or_user_is_404_and_changes_nothing(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    other_own = create_entity(client, headers, name="Otra", nif="87654321X")
    income_id = _create(client, headers, entity_id).json()["id"]
    other_headers = auth_headers(client, email="other@example.com")

    assert _issue(client, headers, other_own, income_id).status_code == 404
    assert _issue(client, other_headers, entity_id, income_id).status_code == 404
    assert _issue(client, headers, entity_id, "00000000-0000-0000-0000-000000000000").status_code == 404
    assert _stored(client, headers, entity_id, income_id)["issued_at"] is None


def test_issuing_needs_a_token(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id).json()["id"]

    assert client.post(_income_url(entity_id, income_id, "/issue")).status_code == 401


def test_marking_as_issued_changes_no_report_figure(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789").json()["id"]
    before = _all_reports(client, headers, entity_id)

    _issue(client, headers, entity_id, income_id)

    assert _all_reports(client, headers, entity_id) == before


# --- payment IBAN (ledger-entries: an income records an optional payment IBAN) ---

ES = "ES9121000418450200051332"
DE = "DE89370400440532013000"


def _account(client, headers, entity_id, iban=ES, **fields):
    response = client.post(
        f"/api/v1/entities/{entity_id}/bank-accounts", json={"iban": iban, **fields}, headers=headers
    )
    assert response.status_code == 201, response.text
    return response.json()


def _insert_income_with_iban(entity_id, iban):
    """A row as the migration leaves it: the old entity IBAN copied as it was, checksum not checked."""
    import uuid
    from datetime import date
    from decimal import Decimal

    from app.models.income import Income
    from tests.conftest import TestingSessionLocal

    with TestingSessionLocal() as session:
        income = Income(
            entity_id=uuid.UUID(entity_id),
            invoice_number="OLD-1",
            issue_date=date(2026, 2, 1),
            client_name="Acme",
            base_amount=Decimal("100.00"),
            payment_iban=iban,
        )
        session.add(income)
        session.commit()
        return str(income.id)


def test_an_income_is_created_without_a_payment_iban_by_default(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    body = _create(client, headers, entity_id).json()

    assert body["payment_iban"] is None


def test_payment_iban_is_stored_normalised(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)

    response = _create(client, headers, entity_id, payment_iban="es91 2100 0418 4502 0005 1332")

    assert response.status_code == 201
    assert _stored(client, headers, entity_id, response.json()["id"])["payment_iban"] == ES


@pytest.mark.parametrize("cleared", [None, "", "   "])
def test_payment_iban_is_cleared_by_null_or_spaces(client, cleared):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, payment_iban=ES).json()["id"]

    response = client.patch(_income_url(entity_id, income_id), json={"payment_iban": cleared}, headers=headers)

    assert response.status_code == 200
    assert response.json()["payment_iban"] is None
    assert response.json()["client_name"] == "Acme Corp"
    assert response.json()["base_amount"] == "1000.00"


def test_a_patch_that_leaves_the_payment_iban_out_keeps_it(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, payment_iban=ES).json()["id"]

    client.patch(_income_url(entity_id, income_id), json={"base_amount": "5.00"}, headers=headers)

    assert _stored(client, headers, entity_id, income_id)["payment_iban"] == ES


def test_payment_iban_of_more_than_34_characters_is_rejected(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id).json()["id"]

    created = _create(client, headers, entity_id, invoice_number="2026-002", payment_iban="E" * 35)
    spaced = _create(client, headers, entity_id, invoice_number="2026-003", payment_iban="E" * 30 + " EEEEE")
    patched = client.patch(_income_url(entity_id, income_id), json={"payment_iban": "E" * 35}, headers=headers)

    assert (created.status_code, spaced.status_code, patched.status_code) == (422, 422, 422)
    assert len(client.get(_url(entity_id), headers=headers).json()) == 1
    assert _stored(client, headers, entity_id, income_id)["payment_iban"] is None


def test_payment_iban_changes_no_report_figure(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    income_id = _create(client, headers, entity_id, client_country="DE", client_tax_id="DE123456789").json()["id"]
    before = _all_reports(client, headers, entity_id)
    libro_before = client.get(
        f"/api/v1/entities/{entity_id}/libro-registro", params={"year": 2026, "quarter": 1}, headers=headers
    ).json()

    client.patch(_income_url(entity_id, income_id), json={"payment_iban": ES}, headers=headers)
    client.patch(_income_url(entity_id, income_id), json={"payment_iban": DE}, headers=headers)

    assert _all_reports(client, headers, entity_id) == before
    assert (
        client.get(
            f"/api/v1/entities/{entity_id}/libro-registro", params={"year": 2026, "quarter": 1}, headers=headers
        ).json()
        == libro_before
    )


def test_a_payment_iban_that_matches_no_account_is_stored_as_given(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    _account(client, headers, entity_id, iban=ES)

    response = _create(client, headers, entity_id, payment_iban=DE.lower())

    assert response.status_code == 201
    assert response.json()["payment_iban"] == DE


def test_editing_or_deleting_an_account_leaves_an_income_payment_iban_unchanged(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    account = _account(client, headers, entity_id, label="Principal")
    income_id = _create(client, headers, entity_id, payment_iban=ES).json()["id"]
    account_url = f"/api/v1/entities/{entity_id}/bank-accounts/{account['id']}"

    client.patch(account_url, json={"iban": DE, "label": "Renamed"}, headers=headers)
    assert _stored(client, headers, entity_id, income_id)["payment_iban"] == ES

    client.delete(account_url, headers=headers)
    assert _stored(client, headers, entity_id, income_id)["payment_iban"] == ES


def test_an_income_with_a_legacy_invalid_payment_iban_can_be_patched_for_another_field(client):
    headers = auth_headers(client)
    entity_id = create_entity(client, headers)
    legacy = "ES0000000000000000000000"
    income_id = _insert_income_with_iban(entity_id, legacy)

    response = client.patch(
        _income_url(entity_id, income_id),
        json={"client_name": "Renamed", "payment_iban": legacy},
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json()["client_name"] == "Renamed"
    assert response.json()["payment_iban"] == legacy
