import uuid
from datetime import date
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import Enum, ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.amortization import AmortizationMethod
from app.database import Base
from app.models.base import TimestampMixin

if TYPE_CHECKING:
    from app.models.entity import LegalEntity
    from app.models.expense import Expense


class Asset(Base, TimestampMixin):
    __tablename__ = "assets"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("legal_entities.id"), index=True)
    # The gasto that is this asset's invoice, if any. At most one asset per gasto (unique); the gasto then counts in
    # Modelo 130 only through this asset's amortization, and the cost follows the gasto's base.
    expense_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("expenses.id", ondelete="RESTRICT"), unique=True, index=True, default=None
    )
    description: Mapped[str] = mapped_column(String(255))
    acquisition_date: Mapped[date]
    acquisition_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    annual_amortization_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    # The server default (the member name, which is what gets stored) lets the column be added to rows that already exist.
    amortization_method: Mapped[AmortizationMethod] = mapped_column(
        Enum(AmortizationMethod, native_enum=False, length=20),
        default=AmortizationMethod.MONTHLY,
        server_default=AmortizationMethod.MONTHLY.name,
    )

    entity: Mapped["LegalEntity"] = relationship(back_populates="assets")
    expense: Mapped["Expense | None"] = relationship(back_populates="asset")
