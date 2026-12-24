import uuid
from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin

if TYPE_CHECKING:
    from app.models.asset import Asset
    from app.models.bank_account import BankAccount
    from app.models.contact import Contact
    from app.models.expense import Expense
    from app.models.income import Income
    from app.models.user import User


class LegalEntity(Base, TimestampMixin):
    __tablename__ = "legal_entities"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    nif: Mapped[str] = mapped_column(String(16))
    cnae_code: Mapped[str | None] = mapped_column(String(10), default=None)
    iae_epigrafe: Mapped[str | None] = mapped_column(String(10), default=None)
    # The economic activity as AEAT's libro registro asks for it; free text, since no code list is validated yet.
    activity_code: Mapped[str | None] = mapped_column(String(5), default=None)
    activity_type: Mapped[str | None] = mapped_column(String(5), default=None)
    # Details an issued invoice prints; all optional. The address is free text, kept with its line breaks.
    address: Mapped[str | None] = mapped_column(Text, default=None)
    email: Mapped[str | None] = mapped_column(String(255), default=None)
    phone: Mapped[str | None] = mapped_column(String(32), default=None)
    iva_regime: Mapped[str] = mapped_column(String(50), default="general")
    irpf_regime: Mapped[str] = mapped_column(String(50), default="estimacion_directa_simplificada")

    owner: Mapped["User"] = relationship(back_populates="entities")
    incomes: Mapped[list["Income"]] = relationship(back_populates="entity", cascade="all, delete-orphan")
    expenses: Mapped[list["Expense"]] = relationship(back_populates="entity", cascade="all, delete-orphan")
    assets: Mapped[list["Asset"]] = relationship(back_populates="entity", cascade="all, delete-orphan")
    contacts: Mapped[list["Contact"]] = relationship(back_populates="entity", cascade="all, delete-orphan")
    bank_accounts: Mapped[list["BankAccount"]] = relationship(back_populates="entity", cascade="all, delete-orphan")
