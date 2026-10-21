import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin


class Asset(Base, TimestampMixin):
    __tablename__ = "assets"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("legal_entities.id"), index=True)
    description: Mapped[str] = mapped_column(String(255))
    acquisition_date: Mapped[date]
    acquisition_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    annual_amortization_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))

    entity: Mapped["LegalEntity"] = relationship(back_populates="assets")
