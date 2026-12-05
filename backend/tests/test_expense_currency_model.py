import uuid
from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy import text

from app.core.categories import ExpenseCategory
from app.core.currencies import ExchangeRateSource
from app.core.operations import OperationType
from app.models.expense import Expense
from tests.conftest import TestingSessionLocal
from tests.helpers import auth_headers, create_entity


@pytest.fixture
def entity_id(client):
    headers = auth_headers(client)
    return uuid.UUID(create_entity(client, headers))


def test_model_defaults_to_eur_without_changing_euro_amounts(entity_id):
    with TestingSessionLocal() as db:
        expense = Expense(
            entity_id=entity_id,
            category=ExpenseCategory.A6297,
            provider_name="Service provider",
            expense_date=date(2026, 11, 16),
            base_amount=Decimal("100.00"),
        )
        db.add(expense)
        db.commit()
        db.refresh(expense)

        assert expense.currency == "EUR"
        assert (
            expense.original_amount,
            expense.exchange_rate,
            expense.exchange_rate_date,
            expense.exchange_rate_source,
        ) == (None,) * 4
        assert (expense.base_amount, expense.iva_amount, expense.total_amount) == (
            Decimal("100.00"), Decimal("21.00"), Decimal("121.00")
        )


def test_server_default_preserves_legacy_expense_values(entity_id):
    expense_id = uuid.uuid4()
    with TestingSessionLocal() as db:
        db.execute(
            text(
                "INSERT INTO expenses "
                "(id, entity_id, category, provider_name, expense_date, base_amount, "
                "iva_rate, deductible_percentage, operation_type) "
                "VALUES (:id, :entity, '6297', 'Legacy service', '2026-11-16', "
                "100, 21, 50, 'TAXABLE')"
            ),
            {"id": expense_id.hex, "entity": entity_id.hex},
        )
        db.commit()
        expense = db.get(Expense, expense_id)

        assert expense.currency == "EUR"
        assert expense.original_amount is expense.exchange_rate is None
        assert expense.exchange_rate_date is expense.exchange_rate_source is None
        assert expense.deductible_base_amount == Decimal("50.00")
        assert expense.deductible_iva_amount == Decimal("10.50")


@pytest.mark.parametrize("source", list(ExchangeRateSource))
def test_usd_snapshot_round_trips_but_properties_use_only_euros(entity_id, source):
    with TestingSessionLocal() as db:
        expense = Expense(
            entity_id=entity_id,
            category=ExpenseCategory.A6297,
            provider_name="USD service",
            expense_date=date(2026, 11, 16),
            currency="USD",
            original_amount=Decimal("1000.00"),
            exchange_rate=Decimal("1.08400001"),
            exchange_rate_date=date(2026, 11, 13),
            exchange_rate_source=source,
            base_amount=Decimal("922.51"),
            iva_rate=Decimal("21.00"),
            deductible_percentage=Decimal("50.00"),
            operation_type=OperationType.TAXABLE,
        )
        db.add(expense)
        db.commit()
        expense_id = expense.id
        db.expunge_all()
        stored = db.get(Expense, expense_id)

        assert (
            stored.currency,
            stored.original_amount,
            stored.exchange_rate,
            stored.exchange_rate_date,
            stored.exchange_rate_source,
        ) == ("USD", Decimal("1000.00"), Decimal("1.08400001"), date(2026, 11, 13), source)
        assert (
            stored.base_amount,
            stored.iva_amount,
            stored.deductible_base_amount,
            stored.deductible_iva_amount,
            stored.total_amount,
        ) == tuple(map(Decimal, ("922.51", "193.73", "461.26", "96.87", "1116.24")))
