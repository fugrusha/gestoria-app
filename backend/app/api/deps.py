import uuid
from decimal import Decimal

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.categories import AMORTIZATION_CATEGORIES, ExpenseCategory
from app.core.operations import OperationType
from app.core.security import decode_access_token
from app.database import get_db
from app.models.contact import Contact
from app.models.entity import LegalEntity
from app.models.expense import Expense
from app.models.user import User
from app.services.ecb_rates import EcbRateProvider, RateProvider

bearer_scheme = HTTPBearer(auto_error=False)


def get_rate_provider() -> RateProvider:
    """The source of exchange rates; a dependency so tests override it with a fake and never reach the network."""
    return EcbRateProvider()


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    token = credentials.credentials
    user_id = decode_access_token(token)
    if user_id is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")

    user = db.get(User, uuid.UUID(user_id))
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")

    return user


def get_owned_entity(
    entity_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LegalEntity:
    """Single chokepoint for multi-tenant isolation: every entity-scoped
    route depends on this, and a mismatched owner 404s rather than 403s, so
    a user can't even confirm another tenant's entity exists."""

    entity = db.get(LegalEntity, entity_id)
    if entity is None or entity.owner_id != current_user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Legal entity not found")

    return entity


def ensure_contact_in_entity(db: Session, entity: LegalEntity, contact_id: uuid.UUID | None) -> None:
    """A contact link must point at a contact of the entity in the request path. Anything else
    (another entity's contact, even the same user's, or an unknown id) is a bad field, not a 404."""

    if contact_id is None:
        return
    contact = db.get(Contact, contact_id)
    if contact is None or contact.entity_id != entity.id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "contact_id must be a contact of this entity")


def ensure_expense_in_entity(db: Session, entity: LegalEntity, expense_id: uuid.UUID) -> Expense:
    """An asset's invoice must be a gasto of the entity in the request path; like a contact link,
    anything else is a bad field, not a 404."""

    expense = db.get(Expense, expense_id)
    if expense is None or expense.entity_id != entity.id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "expense_id must be a gasto of this entity")
    return expense


def ensure_expense_can_have_asset(
    category: ExpenseCategory, operation_type: OperationType, deductible_percentage: Decimal
) -> None:
    """Only a taxable, fully deductible purchase outside the amortization accounts (680-682) can be an asset's invoice, so the
    asset's cost is the invoice base (no non-deductible IVA). Callers pass the values the gasto would have
    after the request."""

    if operation_type != OperationType.TAXABLE:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "A gasto with an asset must be a taxable operation")
    if deductible_percentage != Decimal("100"):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "A gasto with an asset must be 100% deductible"
        )
    if category in AMORTIZATION_CATEGORIES:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "A gasto with an asset cannot be in an amortization account (680, 681 or 682)",
        )


def ensure_asset_cost_valid(cost: Decimal, annual_amortization: Decimal) -> None:
    """The asset invariants (cost above zero, amortization not above cost) on the values after the request."""

    if cost <= 0:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "acquisition_cost must be greater than 0")
    if annual_amortization > cost:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "annual_amortization_amount cannot exceed acquisition_cost"
        )
