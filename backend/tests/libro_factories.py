"""In-memory ledger objects for the libro registro rules: nothing here touches a database."""

import itertools
import uuid
from datetime import date, datetime, timedelta
from decimal import Decimal

from app.core.amortization import AmortizationMethod
from app.core.categories import ExpenseCategory, IncomeCategory
from app.core.invoice_types import InvoiceType
from app.core.operations import OperationType
from app.models.asset import Asset
from app.models.entity import LegalEntity
from app.models.expense import Expense
from app.models.income import Income

_clock = itertools.count()
_numbers = itertools.count(1)


def _created_at() -> datetime:
    """Strictly increasing, so 'created later' is unambiguous."""
    return datetime(2026, 1, 1) + timedelta(seconds=next(_clock))


def make_entity(**overrides) -> LegalEntity:
    values = {
        "id": uuid.uuid4(),
        "owner_id": uuid.uuid4(),
        "name": "Acme S.L.",
        "nif": "B12345678",
        "activity_code": "A",
        "activity_type": "05",
        "iae_epigrafe": "763",
        **overrides,
    }
    return LegalEntity(**values)


def make_income(**overrides) -> Income:
    """A non-subject income to an Estonian business, like the nine of the sample file."""
    values = {
        "id": uuid.uuid4(),
        "invoice_number": f"26{next(_numbers):04d}",
        "issue_date": date(2026, 1, 31),
        "client_name": "Spribe OÜ",
        "client_tax_id": "EE102283929",
        "client_country": "EE",
        "base_amount": Decimal("4800.00"),
        "iva_rate": Decimal("21.00"),
        "irpf_withholding_rate": Decimal("0.00"),
        "operation_type": OperationType.NON_SUBJECT,
        "category": IncomeCategory.A705,
        "created_at": _created_at(),
        **overrides,
    }
    return Income(**values)


def make_expense(**overrides) -> Expense:
    """A taxable, fully deductible gasto from a Spanish provider."""
    values = {
        "id": uuid.uuid4(),
        "category": ExpenseCategory.A623,
        "provider_name": "Ukrainian consulting",
        "provider_tax_id": "B72684988",
        "provider_country": "ES",
        "invoice_number": "2026.0060",
        "invoice_type": InvoiceType.F1,
        "expense_date": date(2026, 1, 2),
        "base_amount": Decimal("80.00"),
        "iva_rate": Decimal("21.00"),
        "deductible_percentage": Decimal("100.00"),
        "operation_type": OperationType.TAXABLE,
        "created_at": _created_at(),
        **overrides,
    }
    return Expense(**values)


def make_asset(**overrides) -> Asset:
    values = {
        "id": uuid.uuid4(),
        "description": "MacBook Pro",
        "acquisition_date": date(2026, 2, 15),
        "acquisition_cost": Decimal("1200.00"),
        "annual_amortization_amount": Decimal("300.00"),
        "amortization_method": AmortizationMethod.MONTHLY,
        "created_at": _created_at(),
        **overrides,
    }
    return Asset(**values)
