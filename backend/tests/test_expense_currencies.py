import pytest

from tests.helpers import auth_headers, create_entity

USD_EXPENSE = {
    "category": "6297",
    "provider_name": "Service provider",
    "expense_date": "2026-11-16",
    "currency": "USD",
    "original_amount": "1000.00",
    "exchange_rate": "1.0840",
    "exchange_rate_date": "2026-11-13",
    "exchange_rate_source": "ecb",
}
FOREIGN_FIELDS = ("original_amount", "exchange_rate", "exchange_rate_date", "exchange_rate_source")


@pytest.fixture
def ctx(client):
    headers = auth_headers(client)
    return client, headers, create_entity(client, headers)


def _url(entity, suffix=""):
    return f"/api/v1/entities/{entity}/expenses{suffix}"


def _create(ctx, **fields):
    client, headers, entity = ctx
    response = client.post(_url(entity), headers=headers, json={**USD_EXPENSE, **fields})
    assert response.status_code == 201, response.text
    return response.json()


def _patch(ctx, expense, changes):
    client, headers, entity = ctx
    return client.patch(_url(entity, f"/{expense['id']}"), headers=headers, json=changes)


def _stored(ctx, expense):
    client, headers, entity = ctx
    return client.get(_url(entity, f"/{expense['id']}"), headers=headers).json()


@pytest.mark.parametrize(
    ("changes", "base"),
    [
        ({"original_amount": "2000.00"}, "1845.02"),
        ({"exchange_rate": "1.1000"}, "909.09"),
        ({"description": "Changed"}, "922.51"),
        ({"expense_date": "2026-12-01"}, "922.51"),
        ({"exchange_rate_date": "2026-11-12"}, "922.51"),
        ({"exchange_rate_source": "manual"}, "922.51"),
    ],
)
def test_patches_use_merged_snapshot_and_only_numeric_inputs_revalue(ctx, changes, base):
    expense = _create(ctx)
    response = _patch(ctx, expense, changes)
    assert response.status_code == 200
    stored = _stored(ctx, expense)
    assert stored["base_amount"] == base
    for field in ("currency", *FOREIGN_FIELDS):
        if field not in changes:
            assert stored[field] == expense[field]


@pytest.mark.parametrize(
    "changes",
    [{"base_amount": "5.00"}, {"base_amount": None}, {"currency": None}]
    + [{field: None} for field in FOREIGN_FIELDS]
    + [{"currency": currency} for currency in ("GBP", "usd", "EURO")]
    + [{"currency": "EUR", field: USD_EXPENSE[field]} for field in FOREIGN_FIELDS],
)
def test_invalid_patch_is_atomic(ctx, changes):
    expense = _create(ctx)
    response = _patch(ctx, expense, {**changes, "description": "Must not persist"})
    assert response.status_code == 422
    assert _stored(ctx, expense) == expense


@pytest.mark.parametrize("base", [None, "900.00"])
def test_usd_to_eur_clears_snapshot_and_optionally_replaces_base(ctx, base):
    expense = _create(ctx)
    changes = {"currency": "EUR"}
    if base is not None:
        changes["base_amount"] = base
    response = _patch(ctx, expense, changes)
    assert response.status_code == 200
    assert response.json()["base_amount"] == (base or "922.51")
    assert response.json()["currency"] == "EUR"
    assert all(response.json()[field] is None for field in FOREIGN_FIELDS)


def test_eur_to_usd_requires_complete_snapshot_and_no_base(ctx):
    expense = _patch(ctx, _create(ctx), {"currency": "EUR"}).json()
    before = expense.copy()
    for changes in (
        {"currency": "USD"},
        {"currency": "USD", "exchange_rate": "1.1"},
        {"exchange_rate": "1.1"},
    ):
        assert _patch(ctx, expense, changes).status_code == 422
        assert _stored(ctx, expense) == before
    snapshot = {field: USD_EXPENSE[field] for field in ("currency", *FOREIGN_FIELDS)}
    response = _patch(ctx, expense, snapshot)
    assert response.status_code == 200
    assert response.json()["currency"] == "USD"
    assert response.json()["base_amount"] == "922.51"


@pytest.mark.parametrize(
    ("rate", "serialized", "base"),
    [
        ("1.0840", "1.0840", "922.51"),
        ("1.08475", "1.08475", "921.87"),
        ("1.08400001", "1.08400001", "922.51"),
        ("1.1", "1.1000", "909.09"),
    ],
)
def test_snapshot_round_trip_create_read_and_list_keeps_exact_rates(ctx, rate, serialized, base):
    client, headers, entity = ctx
    expense = _create(ctx, exchange_rate=rate, deductible_percentage="50.00")
    assert expense["original_amount"] == "1000.00"
    assert expense["exchange_rate"] == serialized
    assert expense["exchange_rate_date"] == "2026-11-13"
    assert expense["expense_date"] == "2026-11-16"
    assert expense["base_amount"] == base
    assert _stored(ctx, expense) == expense
    assert client.get(_url(entity), headers=headers).json() == [expense]
    if rate == "1.0840":
        assert (expense["iva_amount"], expense["deductible_base_amount"], expense["total_amount"]) == (
            "193.73", "461.26", "1116.24"
        )


@pytest.mark.parametrize(
    ("amount", "rate", "base", "total"),
    [("0.01", "2", "0.01", "0.01"), ("0.03", "2", "0.02", "0.02"), ("100.00", "1", "100.00", "121.00")],
)
def test_conversion_rounds_half_up_once_and_original_is_the_pre_tax_base(ctx, amount, rate, base, total):
    expense = _create(ctx, original_amount=amount, exchange_rate=rate)
    assert expense["base_amount"] == base
    assert expense["total_amount"] == total


@pytest.mark.parametrize("operation", ["taxable", "exempt", "non_subject", "reverse_charge"])
@pytest.mark.parametrize("country,tax_id", [("IE", "IE9740425P"), ("US", "US-123"), ("ES", "B12345678")])
def test_currency_never_selects_operation_type_or_provider_country(ctx, operation, country, tax_id):
    expense = _create(ctx, operation_type=operation, provider_country=country, provider_tax_id=tax_id)
    assert expense["operation_type"] == operation
    assert expense["provider_country"] == country
    assert expense["provider_tax_id"] == tax_id
    assert expense["base_amount"] == "922.51"
    assert expense["iva_amount"] == ("193.73" if operation == "taxable" else "0.00")


@pytest.mark.parametrize("missing", FOREIGN_FIELDS)
def test_create_without_any_required_snapshot_field_stores_nothing(ctx, missing):
    client, headers, entity = ctx
    payload = {field: value for field, value in USD_EXPENSE.items() if field != missing}
    assert client.post(_url(entity), json=payload, headers=headers).status_code == 422
    assert client.get(_url(entity), headers=headers).json() == []


@pytest.mark.parametrize(
    "changes",
    [
        {"original_amount": "0"}, {"original_amount": "-1"}, {"original_amount": "1.001"},
        {"exchange_rate": "0"}, {"exchange_rate": "-1"}, {"exchange_rate": "1.084000001"},
        {"exchange_rate_source": "bde"}, {"currency": "GBP"}, {"currency": "usd"},
        {"currency": "EURO"}, {"currency": None}, {"base_amount": None}, {"base_amount": "922.51"},
    ],
)
def test_invalid_create_stores_nothing(ctx, changes):
    client, headers, entity = ctx
    assert client.post(_url(entity), json={**USD_EXPENSE, **changes}, headers=headers).status_code == 422
    assert client.get(_url(entity), headers=headers).json() == []


def test_manual_snapshot_save_and_patch_never_ask_for_a_rate_provider(ctx):
    from app.api.deps import get_rate_provider
    from app.main import app

    def unexpected_provider():
        raise AssertionError("Saving a snapshot must not resolve the rate provider")

    app.dependency_overrides[get_rate_provider] = unexpected_provider
    expense = _create(ctx, exchange_rate_source="manual", exchange_rate="1.1")
    assert expense["exchange_rate_source"] == "manual"
    assert expense["exchange_rate"] == "1.1000"
    assert _patch(ctx, expense, {"exchange_rate": "1.0840"}).status_code == 200


@pytest.mark.parametrize("field", FOREIGN_FIELDS)
def test_eur_create_and_patch_reject_non_null_foreign_values(ctx, field):
    client, headers, entity = ctx
    euro = {
        key: value for key, value in USD_EXPENSE.items()
        if key not in ("currency", *FOREIGN_FIELDS)
    } | {"base_amount": "100.00"}
    assert client.post(_url(entity), json={**euro, field: USD_EXPENSE[field]}, headers=headers).status_code == 422
    expense = client.post(_url(entity), json=euro, headers=headers).json()
    assert expense["currency"] == "EUR"
    assert expense["base_amount"] == "100.00"
    assert all(expense[key] is None for key in FOREIGN_FIELDS)
    assert _patch(ctx, expense, {field: USD_EXPENSE[field]}).status_code == 422
    assert _stored(ctx, expense) == expense


def test_usd_reads_writes_and_links_preserve_auth_and_tenant_boundaries(ctx):
    client, headers, entity = ctx
    expense = _create(ctx)
    other_entity = create_entity(client, headers, name="Other", nif="87654321X")
    intruder = auth_headers(client, email="intruder@example.com")
    intruder_entity = create_entity(client, intruder, name="Theirs", nif="11111111H")
    path = _url(entity, f"/{expense['id']}")

    assert client.get(path).status_code == 401
    assert client.patch(path, json={"exchange_rate": "1.1"}).status_code == 401
    assert client.post(_url(entity), json=USD_EXPENSE).status_code == 401
    for who, wrong_entity in ((intruder, entity), (headers, other_entity), (intruder, intruder_entity)):
        wrong_path = _url(wrong_entity, f"/{expense['id']}")
        assert client.get(wrong_path, headers=who).status_code == 404
        assert client.patch(wrong_path, headers=who, json={"exchange_rate": "1.1"}).status_code == 404
    assert client.post(_url(entity), headers=intruder, json=USD_EXPENSE).status_code == 404

    contact = client.post(
        f"/api/v1/entities/{other_entity}/contacts", headers=headers, json={"name": "Other contact"}
    ).json()
    assert client.post(_url(entity), headers=headers, json={**USD_EXPENSE, "contact_id": contact["id"]}).status_code == 422
    assert _patch(ctx, expense, {"contact_id": contact["id"], "exchange_rate": "1.1"}).status_code == 422

    for who, asset_entity in ((headers, other_entity), (intruder, intruder_entity)):
        assets = f"/api/v1/entities/{asset_entity}/assets"
        payload = {
            "description": "Capitalized service",
            "acquisition_date": "2026-11-16",
            "annual_amortization_amount": "300.00",
            "expense_id": expense["id"],
        }
        assert client.post(assets, headers=who, json=payload).status_code == 422
        standalone = client.post(
            assets, headers=who,
            json={**payload, "expense_id": None, "acquisition_cost": "1000.00"},
        ).json()
        assert client.patch(
            f"{assets}/{standalone['id']}", headers=who, json={"expense_id": expense["id"]}
        ).status_code == 422
        assert client.get(f"{assets}/{standalone['id']}", headers=who).json() == standalone
    assert _stored(ctx, expense) == expense
    assert len(client.get(_url(entity), headers=headers).json()) == 1
