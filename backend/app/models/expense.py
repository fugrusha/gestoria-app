import uuid
from datetime import date
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import Enum, ForeignKey, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.categories import ExpenseCategory, stored_values
from app.core.currencies import Currency, ExchangeRateSource
from app.core.invoice_types import InvoiceType
from app.core.money import money
from app.core.operations import NO_IVA_OPERATIONS, OperationType
from app.database import Base
from app.models.base import TimestampMixin

if TYPE_CHECKING:
    from app.models.asset import Asset
    from app.models.entity import LegalEntity


class Expense(Base, TimestampMixin):
    __tablename__ = "expenses"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("legal_entities.id"), index=True)
    # Where the provider values were copied from; the row keeps its own copy, so this is only a pointer.
    contact_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("contacts.id", ondelete="SET NULL"), index=True, default=None
    )
    # The ContaSimple gasto account ("623"); the column holds the number, not the member name.
    category: Mapped[ExpenseCategory] = mapped_column(
        Enum(ExpenseCategory, native_enum=False, length=50, values_callable=stored_values)
    )
    provider_name: Mapped[str] = mapped_column(String(255))
    provider_tax_id: Mapped[str | None] = mapped_column(String(32), default=None)
    # ISO 3166-1 alpha-2, e.g. "IE"; same VAT-prefix rule as an income's client country.
    provider_country: Mapped[str | None] = mapped_column(String(2), default=None)
    # The provider's own number for the invoice; not unique and read by no report.
    invoice_number: Mapped[str | None] = mapped_column(String(50), default=None)
    # The server default (the member name, which is what gets stored) lets the column be added to rows that already exist.
    invoice_type: Mapped[InvoiceType] = mapped_column(
        Enum(InvoiceType, native_enum=False, length=2),
        default=InvoiceType.F1,
        server_default=InvoiceType.F1.name,
    )
    description: Mapped[str | None] = mapped_column(String(500), default=None)
    expense_date: Mapped[date]
    # Always euros; foreign service bases are converted before saving, never from a live rate on read.
    base_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    currency: Mapped[str] = mapped_column(String(3), default=Currency.EUR.value, server_default=Currency.EUR.value)
    # Pre-tax invoice base, not the bank debit or foreign-tax-inclusive total. All four are null for EUR.
    original_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), default=None)
    exchange_rate: Mapped[Decimal | None] = mapped_column(Numeric(18, 8), default=None)
    exchange_rate_date: Mapped[date | None] = mapped_column(default=None)
    exchange_rate_source: Mapped[ExchangeRateSource | None] = mapped_column(
        Enum(ExchangeRateSource, native_enum=False, length=10, values_callable=stored_values), default=None
    )
    iva_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("21.00"))
    deductible_percentage: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("100.00"))
    operation_type: Mapped[OperationType] = mapped_column(
        Enum(OperationType, native_enum=False, length=20), default=OperationType.TAXABLE
    )

    entity: Mapped["LegalEntity"] = relationship(back_populates="expenses")
    asset: Mapped["Asset | None"] = relationship(back_populates="expense")

    @property
    def asset_id(self) -> uuid.UUID | None:
        return self.asset.id if self.asset is not None else None

    @property
    def iva_amount(self) -> Decimal:
        if self.operation_type in NO_IVA_OPERATIONS:
            return Decimal("0.00")
        return money(self.base_amount * self.iva_rate / 100)

    @property
    def deductible_iva_amount(self) -> Decimal:
        return money(self.iva_amount * self.deductible_percentage / 100)

    @property
    def deductible_base_amount(self) -> Decimal:
        return money(self.base_amount * self.deductible_percentage / 100)

    @property
    def total_amount(self) -> Decimal:
        return self.base_amount + self.iva_amount
