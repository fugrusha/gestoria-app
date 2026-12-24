import uuid
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import Enum, ForeignKey, Numeric, String, Text, func, select
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship

from app.core.categories import ExpenseCategory, IncomeCategory, stored_values
from app.core.operations import OperationType
from app.database import Base
from app.models.base import TimestampMixin
from app.models.expense import Expense
from app.models.income import Income

if TYPE_CHECKING:
    from app.models.entity import LegalEntity


class Contact(Base, TimestampMixin):
    """A client or proveedor of a legal entity. Picking one in a new income or expense copies its
    values onto the row; the row keeps its own copy and only points back here."""

    __tablename__ = "contacts"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("legal_entities.id"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    tax_id: Mapped[str | None] = mapped_column(String(32), default=None)
    # ISO 3166-1 alpha-2, e.g. "DE".
    country: Mapped[str | None] = mapped_column(String(2), default=None)
    # Free text kept with its line breaks. Copied into a new income's client address, never used as a default.
    address: Mapped[str | None] = mapped_column(Text, default=None)

    # Defaults offered when the contact is picked; null means "no preference".
    default_iva_rate: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), default=None)
    default_operation_type: Mapped[OperationType | None] = mapped_column(
        Enum(OperationType, native_enum=False, length=20), default=None
    )
    default_irpf_rate: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), default=None)
    default_description: Mapped[str | None] = mapped_column(String(500), default=None)
    default_category: Mapped[ExpenseCategory | None] = mapped_column(
        Enum(ExpenseCategory, native_enum=False, length=50, values_callable=stored_values), default=None
    )
    default_income_category: Mapped[IncomeCategory | None] = mapped_column(
        Enum(IncomeCategory, native_enum=False, length=4, values_callable=stored_values), default=None
    )
    default_deductible_percentage: Mapped[Decimal | None] = mapped_column(Numeric(5, 2), default=None)

    entity: Mapped["LegalEntity"] = relationship(back_populates="contacts")


# How many entries point at the contact, computed in the same SELECT (no N+1).
Contact.income_count = column_property(
    select(func.count(Income.id)).where(Income.contact_id == Contact.id).correlate_except(Income).scalar_subquery()
)
Contact.expense_count = column_property(
    select(func.count(Expense.id)).where(Expense.contact_id == Contact.id).correlate_except(Expense).scalar_subquery()
)
