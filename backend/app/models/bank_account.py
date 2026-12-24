import uuid
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin

if TYPE_CHECKING:
    from app.models.entity import LegalEntity


class BankAccount(Base, TimestampMixin):
    """A bank account of a legal entity, always in euros (no currency is stored). An income's payment IBAN is
    copied from one of these and keeps no pointer back, so editing or deleting an account never changes an invoice."""

    __tablename__ = "bank_accounts"
    # One row per IBAN within an entity; the API checks first for a clear 409, this is the guarantee when two
    # requests race. The same IBAN may appear in two entities (a joint account of two legal entities).
    __table_args__ = (UniqueConstraint("entity_id", "iban", name="uq_bank_accounts_entity_id_iban"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("legal_entities.id"), index=True)
    # Stored without spaces and in upper case.
    iban: Mapped[str] = mapped_column(String(34))
    label: Mapped[str | None] = mapped_column(String(100), default=None)

    entity: Mapped["LegalEntity"] = relationship(back_populates="bank_accounts")
