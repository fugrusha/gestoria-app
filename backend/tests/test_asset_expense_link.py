import pytest

from tests.helpers import auth_headers, create_entity
from tests.test_expense_currencies import USD_EXPENSE

LAPTOP = {
    "category": "6293",
    "provider_name": "PCComponentes",
    "description": "Laptop",
    "expense_date": "2026-03-10",
    "base_amount": "1500.00",
}
ASSET = {
    "description": "Laptop",
    "acquisition_date": "2026-03-12",
    "annual_amortization_amount": "300.00",
}


@pytest.fixture
def ctx(client):
    headers = auth_headers(client)
    return client, headers, create_entity(client, headers)


def _expenses(entity_id, suffix=""):
    return f"/api/v1/entities/{entity_id}/expenses{suffix}"


def _assets(entity_id, suffix=""):
    return f"/api/v1/entities/{entity_id}/assets{suffix}"


def _expense(ctx, **overrides):
    client, headers, entity_id = ctx
    response = client.post(_expenses(entity_id), json={**LAPTOP, **overrides}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def _link(ctx, expense_id, **overrides):
    client, headers, entity_id = ctx
    return client.post(_assets(entity_id), json={**ASSET, "expense_id": expense_id, **overrides}, headers=headers)


def _get(ctx, path):
    client, headers, _ = ctx
    return client.get(path, headers=headers).json()


# --- An asset can link to the gasto that is its invoice ---


def test_link_is_returned_on_both_sides(ctx):
    expense = _expense(ctx)

    response = _link(ctx, expense["id"])

    assert response.status_code == 201
    asset = response.json()
    assert asset["expense_id"] == expense["id"]
    assert _get(ctx, _expenses(ctx[2], f"/{expense['id']}"))["asset_id"] == asset["id"]


def test_link_is_optional(ctx):
    client, headers, entity_id = ctx

    response = client.post(_assets(entity_id), json={**ASSET, "acquisition_cost": "1815.00"}, headers=headers)

    assert response.status_code == 201
    assert response.json()["expense_id"] is None
    assert response.json()["acquisition_cost"] == "1815.00"
    assert _expense(ctx)["asset_id"] is None


def test_existing_assets_and_gastos_read_with_null_links(ctx):
    client, headers, entity_id = ctx
    standalone = client.post(_assets(entity_id), json={**ASSET, "acquisition_cost": "900.00"}, headers=headers).json()
    expense = _expense(ctx)

    assert _get(ctx, _assets(entity_id, f"/{standalone['id']}"))["expense_id"] is None
    assert [e["asset_id"] for e in _get(ctx, _expenses(entity_id))] == [None]
    assert expense["base_amount"] == "1500.00"


# --- A link must point to a gasto of the same entity ---


def test_link_to_gasto_of_another_entity_of_the_same_user_is_rejected(ctx):
    client, headers, entity_id = ctx
    other_entity_id = create_entity(client, headers, name="Otra", nif="87654321X")
    other_expense = client.post(_expenses(other_entity_id), json=LAPTOP, headers=headers).json()

    created = _link(ctx, other_expense["id"])
    asset = client.post(_assets(entity_id), json={**ASSET, "acquisition_cost": "1500.00"}, headers=headers).json()
    patched = client.patch(
        _assets(entity_id, f"/{asset['id']}"), json={"expense_id": other_expense["id"]}, headers=headers
    )

    assert created.status_code == 422
    assert patched.status_code == 422
    assert _get(ctx, _assets(entity_id, f"/{asset['id']}"))["expense_id"] is None
    assert len(_get(ctx, _assets(entity_id))) == 1


def test_link_to_unknown_gasto_is_rejected(ctx):
    response = _link(ctx, "00000000-0000-0000-0000-000000000000")

    assert response.status_code == 422
    assert _get(ctx, _assets(ctx[2])) == []


# --- A gasto has at most one asset ---


def test_second_asset_for_the_same_gasto_is_rejected(ctx):
    expense = _expense(ctx)
    first = _link(ctx, expense["id"]).json()

    second = _link(ctx, expense["id"])

    assert second.status_code == 409
    assert [a["id"] for a in _get(ctx, _assets(ctx[2]))] == [first["id"]]


def test_patching_an_asset_onto_a_taken_gasto_is_rejected(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    _link(ctx, expense["id"])
    other = client.post(_assets(entity_id), json={**ASSET, "acquisition_cost": "900.00"}, headers=headers).json()

    response = client.patch(
        _assets(entity_id, f"/{other['id']}"), json={"expense_id": expense["id"]}, headers=headers
    )

    assert response.status_code == 409
    assert _get(ctx, _assets(entity_id, f"/{other['id']}"))["expense_id"] is None


def test_asset_resaved_with_its_own_link_is_accepted(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    asset = _link(ctx, expense["id"]).json()

    response = client.patch(
        _assets(entity_id, f"/{asset['id']}"), json={"expense_id": expense["id"]}, headers=headers
    )

    assert response.status_code == 200
    assert response.json() == asset


# --- Only a fully deductible taxable gasto outside the amortization accounts can have an asset ---


def test_eligible_gasto_is_accepted(ctx):
    expense = _expense(ctx, category="6293", operation_type="taxable", deductible_percentage="100.00")

    assert _link(ctx, expense["id"]).status_code == 201


def test_partly_deductible_gasto_is_rejected(ctx):
    expense = _expense(ctx, deductible_percentage="50.00")

    response = _link(ctx, expense["id"])

    assert response.status_code == 422
    assert _get(ctx, _assets(ctx[2])) == []


@pytest.mark.parametrize("operation_type", ["exempt", "non_subject", "reverse_charge"])
def test_not_taxable_gasto_is_rejected(ctx, operation_type):
    expense = _expense(ctx, operation_type=operation_type)

    assert _link(ctx, expense["id"]).status_code == 422
    assert _get(ctx, _assets(ctx[2])) == []


@pytest.mark.parametrize("category", ["680", "681", "682"])
def test_amortization_account_gasto_is_rejected(ctx, category):
    expense = _expense(ctx, category=category)

    assert _link(ctx, expense["id"]).status_code == 422
    assert _get(ctx, _assets(ctx[2])) == []


@pytest.mark.parametrize(
    "patch",
    [
        {"deductible_percentage": "50.00"},
        {"operation_type": "exempt"},
        {"category": "680"},
        {"category": "681"},
        {"category": "682"},
    ],
)
def test_gasto_with_an_asset_cannot_stop_qualifying(ctx, patch):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    _link(ctx, expense["id"])

    response = client.patch(_expenses(entity_id, f"/{expense['id']}"), json=patch, headers=headers)

    assert response.status_code == 422
    stored = _get(ctx, _expenses(entity_id, f"/{expense['id']}"))
    assert stored["deductible_percentage"] == "100.00"
    assert stored["operation_type"] == "taxable"
    assert stored["category"] == "6293"


def test_gasto_without_an_asset_can_still_change_freely(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)

    response = client.patch(
        _expenses(entity_id, f"/{expense['id']}"), json={"deductible_percentage": "50.00"}, headers=headers
    )

    assert response.status_code == 200


# --- A linked asset's cost is the invoice base ---


def test_cost_is_taken_from_the_gasto(ctx):
    expense = _expense(ctx)

    asset = _link(ctx, expense["id"]).json()

    assert asset["acquisition_cost"] == "1500.00"


def test_cost_supplied_and_equal_is_accepted(ctx):
    expense = _expense(ctx)

    assert _link(ctx, expense["id"], acquisition_cost="1500.00").status_code == 201


def test_cost_supplied_and_different_is_rejected_on_create_and_patch(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)

    created = _link(ctx, expense["id"], acquisition_cost="1815.00")
    asset = _link(ctx, expense["id"]).json()
    patched = client.patch(
        _assets(entity_id, f"/{asset['id']}"), json={"acquisition_cost": "1815.00"}, headers=headers
    )

    assert created.status_code == 422
    assert patched.status_code == 422
    assert _get(ctx, _assets(entity_id, f"/{asset['id']}"))["acquisition_cost"] == "1500.00"
    assert len(_get(ctx, _assets(entity_id))) == 1


def test_cost_follows_the_base_of_the_gasto(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    asset = _link(ctx, expense["id"]).json()

    response = client.patch(
        _expenses(entity_id, f"/{expense['id']}"), json={"base_amount": "1400.00"}, headers=headers
    )

    assert response.status_code == 200
    assert _get(ctx, _assets(entity_id, f"/{asset['id']}"))["acquisition_cost"] == "1400.00"


def test_standalone_asset_without_a_cost_is_rejected(ctx):
    client, headers, entity_id = ctx

    response = client.post(_assets(entity_id), json=ASSET, headers=headers)

    assert response.status_code == 422
    assert _get(ctx, _assets(entity_id)) == []


# --- Editing the base cannot push the amortization above the cost ---


def test_base_lowered_below_the_amortization_is_rejected(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    asset = _link(ctx, expense["id"], annual_amortization_amount="300.00").json()

    response = client.patch(
        _expenses(entity_id, f"/{expense['id']}"), json={"base_amount": "200.00"}, headers=headers
    )

    assert response.status_code == 422
    assert _get(ctx, _expenses(entity_id, f"/{expense['id']}"))["base_amount"] == "1500.00"
    assert _get(ctx, _assets(entity_id, f"/{asset['id']}"))["acquisition_cost"] == "1500.00"


def test_base_not_above_zero_is_rejected_for_a_gasto_with_an_asset(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    _link(ctx, expense["id"], annual_amortization_amount="0.00")

    response = client.patch(
        _expenses(entity_id, f"/{expense['id']}"), json={"base_amount": "-10.00"}, headers=headers
    )

    assert response.status_code == 422


# --- A linked asset keeps its own start of depreciation ---


def test_start_of_depreciation_defaults_to_the_invoice_date(ctx):
    client, headers, entity_id = ctx

    response = client.post(
        _expenses(entity_id), json={**LAPTOP, "asset": {"annual_amortization_amount": "300.00"}}, headers=headers
    )

    asset = _get(ctx, _assets(entity_id))[0]
    assert response.status_code == 201
    assert asset["acquisition_date"] == "2026-03-10"


def test_explicit_start_of_depreciation_is_kept(ctx):
    client, headers, entity_id = ctx

    client.post(
        _expenses(entity_id),
        json={**LAPTOP, "asset": {"annual_amortization_amount": "300.00", "acquisition_date": "2026-03-20"}},
        headers=headers,
    )

    assert _get(ctx, _assets(entity_id))[0]["acquisition_date"] == "2026-03-20"
    assert _get(ctx, _expenses(entity_id))[0]["expense_date"] == "2026-03-10"


def test_invoice_date_edit_leaves_the_asset_date_alone(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    asset = _link(ctx, expense["id"], acquisition_date="2026-03-20").json()

    client.patch(_expenses(entity_id, f"/{expense['id']}"), json={"expense_date": "2026-04-02"}, headers=headers)

    assert _get(ctx, _assets(entity_id, f"/{asset['id']}"))["acquisition_date"] == "2026-03-20"


# --- A gasto and its asset can be created together ---


def test_gasto_and_asset_are_created_together(ctx):
    client, headers, entity_id = ctx

    response = client.post(
        _expenses(entity_id),
        json={**LAPTOP, "asset": {"annual_amortization_amount": "300.00", "amortization_method": "quarterly"}},
        headers=headers,
    )

    assert response.status_code == 201
    expense = response.json()
    assets = _get(ctx, _assets(entity_id))
    assert len(assets) == 1
    assert expense["asset_id"] == assets[0]["id"]
    assert assets[0]["expense_id"] == expense["id"]
    assert assets[0]["description"] == "Laptop"
    assert assets[0]["acquisition_cost"] == "1500.00"
    assert assets[0]["amortization_method"] == "quarterly"


def test_asset_description_falls_back_to_the_provider(ctx):
    client, headers, entity_id = ctx
    laptop = {key: value for key, value in LAPTOP.items() if key != "description"}

    client.post(
        _expenses(entity_id), json={**laptop, "asset": {"annual_amortization_amount": "300.00"}}, headers=headers
    )

    assert _get(ctx, _assets(entity_id))[0]["description"] == "PCComponentes"


def test_amortization_above_the_base_stores_neither(ctx):
    client, headers, entity_id = ctx

    response = client.post(
        _expenses(entity_id), json={**LAPTOP, "asset": {"annual_amortization_amount": "1500.01"}}, headers=headers
    )

    assert response.status_code == 422
    assert _get(ctx, _expenses(entity_id)) == []
    assert _get(ctx, _assets(entity_id)) == []


@pytest.mark.parametrize(
    "overrides",
    [
        {"category": "680"},
        {"category": "681"},
        {"category": "682"},
        {"deductible_percentage": "50.00"},
        {"operation_type": "exempt"},
    ],
)
def test_ineligible_gasto_with_asset_details_stores_neither(ctx, overrides):
    client, headers, entity_id = ctx

    response = client.post(
        _expenses(entity_id),
        json={**LAPTOP, **overrides, "asset": {"annual_amortization_amount": "300.00"}},
        headers=headers,
    )

    assert response.status_code == 422
    assert _get(ctx, _expenses(entity_id)) == []
    assert _get(ctx, _assets(entity_id)) == []


def test_gasto_without_asset_details_has_no_asset(ctx):
    expense = _expense(ctx)

    assert expense["asset_id"] is None
    assert _get(ctx, _assets(ctx[2])) == []


# --- An existing asset can be linked or unlinked ---


def test_existing_asset_can_be_linked(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    asset = client.post(_assets(entity_id), json={**ASSET, "acquisition_cost": "1500.00"}, headers=headers).json()

    response = client.patch(
        _assets(entity_id, f"/{asset['id']}"), json={"expense_id": expense["id"]}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["expense_id"] == expense["id"]
    assert response.json()["acquisition_cost"] == "1500.00"


def test_cost_follows_the_gasto_on_linking(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    asset = client.post(_assets(entity_id), json={**ASSET, "acquisition_cost": "1815.00"}, headers=headers).json()

    response = client.patch(
        _assets(entity_id, f"/{asset['id']}"), json={"expense_id": expense["id"]}, headers=headers
    )

    assert response.json()["acquisition_cost"] == "1500.00"


def test_unlinking_keeps_the_last_cost(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    asset = _link(ctx, expense["id"]).json()

    response = client.patch(_assets(entity_id, f"/{asset['id']}"), json={"expense_id": None}, headers=headers)

    assert response.status_code == 200
    assert response.json()["expense_id"] is None
    assert response.json()["acquisition_cost"] == "1500.00"
    assert _get(ctx, _expenses(entity_id, f"/{expense['id']}"))["asset_id"] is None


def test_other_fields_still_cannot_be_nulled(ctx):
    client, headers, entity_id = ctx
    asset = client.post(_assets(entity_id), json={**ASSET, "acquisition_cost": "1500.00"}, headers=headers).json()

    response = client.patch(
        _assets(entity_id, f"/{asset['id']}"), json={"description": None}, headers=headers
    )

    assert response.status_code == 422


def test_other_fields_of_a_linked_asset_stay_editable(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    asset = _link(ctx, expense["id"]).json()

    response = client.patch(
        _assets(entity_id, f"/{asset['id']}"),
        json={"annual_amortization_amount": "250.00", "amortization_method": "full_year"},
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json()["annual_amortization_amount"] == "250.00"
    assert response.json()["acquisition_cost"] == "1500.00"


# --- A gasto with an asset cannot be deleted ---


def test_gasto_with_an_asset_cannot_be_deleted(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    asset = _link(ctx, expense["id"]).json()

    response = client.delete(_expenses(entity_id, f"/{expense['id']}"), headers=headers)

    assert response.status_code == 409
    assert _get(ctx, _expenses(entity_id, f"/{expense['id']}"))["asset_id"] == asset["id"]
    assert len(_get(ctx, _assets(entity_id))) == 1


def test_deleting_the_asset_leaves_the_gasto(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    asset = _link(ctx, expense["id"]).json()

    response = client.delete(_assets(entity_id, f"/{asset['id']}"), headers=headers)

    assert response.status_code == 204
    assert _get(ctx, _expenses(entity_id, f"/{expense['id']}"))["asset_id"] is None


def test_gasto_without_an_asset_is_deleted_as_before(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)

    assert client.delete(_expenses(entity_id, f"/{expense['id']}"), headers=headers).status_code == 204


def test_gasto_can_be_deleted_after_its_asset(ctx):
    client, headers, entity_id = ctx
    expense = _expense(ctx)
    asset = _link(ctx, expense["id"]).json()
    client.delete(_assets(entity_id, f"/{asset['id']}"), headers=headers)

    assert client.delete(_expenses(entity_id, f"/{expense['id']}"), headers=headers).status_code == 204


# --- Cost and base agree after every path; isolation ---


def test_cost_equals_base_after_every_path(ctx):
    client, headers, entity_id = ctx

    def assert_in_sync():
        for asset in _get(ctx, _assets(entity_id)):
            if asset["expense_id"] is not None:
                expense = _get(ctx, _expenses(entity_id, f"/{asset['expense_id']}"))
                assert asset["acquisition_cost"] == expense["base_amount"]

    created_together = client.post(
        _expenses(entity_id), json={**LAPTOP, "asset": {"annual_amortization_amount": "300.00"}}, headers=headers
    ).json()
    assert_in_sync()
    client.patch(_expenses(entity_id, f"/{created_together['id']}"), json={"base_amount": "1234.56"}, headers=headers)
    assert_in_sync()

    expense = _expense(ctx, base_amount="800.00")
    linked = _link(ctx, expense["id"], annual_amortization_amount="100.00").json()
    assert_in_sync()
    client.patch(_expenses(entity_id, f"/{expense['id']}"), json={"base_amount": "850.00"}, headers=headers)
    assert_in_sync()

    standalone = client.post(_assets(entity_id), json={**ASSET, "acquisition_cost": "999.00"}, headers=headers).json()
    other = _expense(ctx, base_amount="640.00")
    client.patch(_assets(entity_id, f"/{standalone['id']}"), json={"expense_id": other["id"]}, headers=headers)
    assert_in_sync()

    client.patch(_assets(entity_id, f"/{linked['id']}"), json={"expense_id": None}, headers=headers)
    assert_in_sync()


def test_another_user_cannot_link_read_or_create_against_the_gasto(client):
    owner = auth_headers(client)
    entity_id = create_entity(client, owner)
    expense = client.post(_expenses(entity_id), json=LAPTOP, headers=owner).json()
    intruder = auth_headers(client, email="intruder@example.com")
    intruder_entity_id = create_entity(client, intruder, name="Mía", nif="11111111H")

    on_foreign_entity = client.post(
        _assets(entity_id), json={**ASSET, "expense_id": expense["id"]}, headers=intruder
    )
    on_own_entity = client.post(
        _assets(intruder_entity_id), json={**ASSET, "expense_id": expense["id"]}, headers=intruder
    )
    combined = client.post(
        _expenses(entity_id), json={**LAPTOP, "asset": {"annual_amortization_amount": "300.00"}}, headers=intruder
    )

    assert on_foreign_entity.status_code == 404
    assert on_own_entity.status_code == 422
    assert combined.status_code == 404
    assert client.get(_assets(entity_id), headers=owner).json() == []
    assert client.get(_assets(intruder_entity_id), headers=intruder).json() == []


# --- the new gasto fields do not get in the way of an amortized purchase ---


def test_gasto_created_with_its_asset_keeps_the_new_fields(ctx):
    client, headers, entity_id = ctx

    response = client.post(
        _expenses(entity_id),
        json={
            **LAPTOP,
            "invoice_number": "PC-2026-118",
            "provider_country": "ES",
            "invoice_type": "F2",
            "asset": {"annual_amortization_amount": "300.00"},
        },
        headers=headers,
    )

    expense = response.json()
    assert response.status_code == 201, response.text
    assert expense["invoice_number"] == "PC-2026-118"
    assert expense["provider_country"] == "ES"
    assert expense["invoice_type"] == "F2"
    assert expense["asset_id"] is not None
    assert len(_get(ctx, _assets(entity_id))) == 1


# --- USD capitalized services: every asset amount remains EUR ---


def _usd_service(ctx, **overrides):
    client, headers, entity = ctx
    response = client.post(_expenses(entity), json={**USD_EXPENSE, **overrides}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def test_usd_service_and_asset_are_created_with_converted_cost(ctx):
    expense = _usd_service(ctx, asset={"annual_amortization_amount": "300.00", "acquisition_date": "2026-11-20"})
    asset = _get(ctx, _assets(ctx[2]))[0]
    assert asset["id"] == expense["asset_id"]
    assert expense["base_amount"] == asset["acquisition_cost"] == "922.51"
    assert asset["annual_amortization_amount"] == "300.00"
    assert asset["acquisition_date"] == "2026-11-20"


@pytest.mark.parametrize(
    "overrides",
    [
        {"asset": {"annual_amortization_amount": "950.00"}},
        {"asset": {"annual_amortization_amount": "300.00"}, "exchange_rate": None},
        {"asset": {"annual_amortization_amount": "300.00"}, "operation_type": "reverse_charge"},
        {"asset": {"annual_amortization_amount": "300.00"}, "category": "681"},
        {"asset": {"annual_amortization_amount": "300.00"}, "deductible_percentage": "50"},
    ],
)
def test_invalid_combined_usd_create_stores_neither_row(ctx, overrides):
    client, headers, entity = ctx
    response = client.post(_expenses(entity), json={**USD_EXPENSE, **overrides}, headers=headers)
    assert response.status_code == 422
    assert _get(ctx, _expenses(entity)) == _get(ctx, _assets(entity)) == []


def test_existing_asset_can_link_to_usd_service_using_its_euro_base(ctx):
    client, headers, entity = ctx
    expense = _usd_service(ctx)
    asset = client.post(_assets(entity), json={**ASSET, "acquisition_cost": "1500.00"}, headers=headers).json()
    linked = client.patch(_assets(entity, f"/{asset['id']}"), json={"expense_id": expense["id"]}, headers=headers)
    assert linked.status_code == 200
    assert linked.json()["acquisition_cost"] == "922.51"
    assert linked.json()["annual_amortization_amount"] == "300.00"
    assert linked.json()["acquisition_date"] == ASSET["acquisition_date"]


@pytest.mark.parametrize(
    ("changes", "cost"),
    [
        ({"exchange_rate": "1.1000"}, "909.09"),
        ({"original_amount": "2000.00"}, "1845.02"),
        ({"currency": "EUR"}, "922.51"),
        ({"currency": "EUR", "base_amount": "900.00"}, "900.00"),
        ({"expense_date": "2026-12-01"}, "922.51"),
        ({"exchange_rate_date": "2026-11-12"}, "922.51"),
        ({"exchange_rate_source": "manual"}, "922.51"),
        ({"description": "Revised service"}, "922.51"),
    ],
)
def test_usd_asset_cost_follows_numeric_edits_only_and_keeps_annual_and_start_date(ctx, changes, cost):
    client, headers, entity = ctx
    expense = _usd_service(ctx, asset={"annual_amortization_amount": "300.00", "acquisition_date": "2026-11-20"})
    response = client.patch(_expenses(entity, f"/{expense['id']}"), json=changes, headers=headers)
    assert response.status_code == 200
    asset = _get(ctx, _assets(entity, f"/{expense['asset_id']}"))
    assert response.json()["base_amount"] == asset["acquisition_cost"] == cost
    assert asset["annual_amortization_amount"] == "300.00"
    assert asset["acquisition_date"] == "2026-11-20"


def test_eur_linked_expense_can_be_switched_to_usd(ctx):
    client, headers, entity = ctx
    expense = _expense(ctx)
    asset = _link(ctx, expense["id"]).json()
    snapshot = {key: value for key, value in USD_EXPENSE.items() if key.startswith("exchange_") or key in ("currency", "original_amount")}
    response = client.patch(_expenses(entity, f"/{expense['id']}"), json=snapshot, headers=headers)
    assert response.status_code == 200
    assert response.json()["base_amount"] == "922.51"
    assert _get(ctx, _assets(entity, f"/{asset['id']}"))["acquisition_cost"] == "922.51"


@pytest.mark.parametrize("changes", [{"exchange_rate": "4.0000"}, {"original_amount": "200.00"}, {"currency": "EUR", "base_amount": "200.00"}])
def test_usd_edit_rejected_below_annual_amortization_rolls_back_both_complete_rows(ctx, changes):
    client, headers, entity = ctx
    expense = _usd_service(ctx, asset={"annual_amortization_amount": "300.00"})
    asset = _get(ctx, _assets(entity, f"/{expense['asset_id']}"))
    response = client.patch(
        _expenses(entity, f"/{expense['id']}"),
        json={**changes, "description": "Must not persist", "expense_date": "2026-12-01"},
        headers=headers,
    )
    assert response.status_code == 422
    assert _get(ctx, _expenses(entity, f"/{expense['id']}")) == expense
    assert _get(ctx, _assets(entity, f"/{asset['id']}")) == asset
