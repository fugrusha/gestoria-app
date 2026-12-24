import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    DateTime,
    Enum,
    ForeignKey,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.categories import IncomeCategory, stored_values
from app.core.currencies import Currency, ExchangeRateSource
from app.core.invoice_types import RectificationCode
from app.core.money import money
from app.core.operations import NO_IVA_OPERATIONS, OperationType
from app.database import Base
from app.models.base import TimestampMixin

if TYPE_CHECKING:
    from app.models.entity import LegalEntity


class Income(Base, TimestampMixin):
    __tablename__ = "incomes"
    # The number tells invoices apart within one legal entity; the API checks first for a clear 409, this is the
    # guarantee under concurrent requests.
    __table_args__ = (UniqueConstraint("entity_id", "invoice_number", name="uq_incomes_entity_id_invoice_number"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("legal_entities.id"), index=True)
    # Where the client values were copied from; the row keeps its own copy, so this is only a pointer.
    contact_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("contacts.id", ondelete="SET NULL"), index=True, default=None
    )
    invoice_number: Mapped[str] = mapped_column(String(50))
    issue_date: Mapped[date]
    client_name: Mapped[str] = mapped_column(String(255))
    client_tax_id: Mapped[str | None] = mapped_column(String(32), default=None)
    # ISO 3166-1 alpha-2, e.g. "DE"; decides whether the income belongs on Modelo 349.
    client_country: Mapped[str | None] = mapped_column(String(2), default=None)
    # Free text kept with its line breaks; copied from the contact at pick time like the other client values.
    client_address: Mapped[str | None] = mapped_column(Text, default=None)
    description: Mapped[str | None] = mapped_column(String(500), default=None)
    # Always euros: typed for a euro income, derived (original amount / rate, rounded once) for a foreign one, so every
    # report and the libro registro read it without knowing about currencies.
    base_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    # ISO 4217. A euro income has the four fields below null; a foreign one has all four, a snapshot like a contact's
    # values (nothing joins the exchange_rates cache, so a later lookup never moves a stored income).
    currency: Mapped[str] = mapped_column(String(3), default=Currency.EUR.value, server_default=Currency.EUR.value)
    original_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), default=None)
    # Units of the currency per 1 EUR, as the ECB publishes it, so euros = original_amount / exchange_rate.
    exchange_rate: Mapped[Decimal | None] = mapped_column(Numeric(18, 8), default=None)
    # The date of the observation the rate comes from (what the lookup answered), not necessarily the issue date.
    exchange_rate_date: Mapped[date | None] = mapped_column(default=None)
    exchange_rate_source: Mapped[ExchangeRateSource | None] = mapped_column(
        Enum(ExchangeRateSource, native_enum=False, length=10, values_callable=stored_values), default=None
    )
    iva_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("21.00"))
    irpf_withholding_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("15.00"))
    operation_type: Mapped[OperationType] = mapped_column(
        Enum(OperationType, native_enum=False, length=20), default=OperationType.TAXABLE
    )
    # The ContaSimple ingreso account ("705"); the column holds the number, not the member name. Read by no report.
    category: Mapped[IncomeCategory] = mapped_column(
        Enum(IncomeCategory, native_enum=False, length=4, values_callable=stored_values), default=IncomeCategory.A705
    )
    # Printed under the totals of the PDF invoice ("Observaciones"), e.g. the legal mention.
    notes: Mapped[str | None] = mapped_column(Text, default=None)
    # The IBAN the invoice asks to be paid into: a copy of an account's IBAN, with no pointer to the account, so
    # editing or deleting the account never changes an invoice. Never checksummed here (a legacy value must not block
    # an unrelated edit) and read by no report.
    payment_iban: Mapped[str | None] = mapped_column(String(34), default=None)
    # Set once by POST .../issue, never by create or update and never cleared. Null means not issued from the app.
    issued_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)

    # Set together, on a factura rectificativa only: the issued invoice it corrects, why (AEAT's R1 to R4) and in
    # words. Its amounts are the differences from that invoice, so they are usually negative and every report just adds
    # them. An issued invoice cannot be deleted, so SET NULL only matters while a whole entity is being deleted.
    rectifies_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("incomes.id", ondelete="SET NULL"), index=True, default=None
    )
    rectification_code: Mapped[RectificationCode | None] = mapped_column(
        Enum(RectificationCode, native_enum=False, length=2), default=None
    )
    rectification_reason: Mapped[str | None] = mapped_column(String(500), default=None)

    entity: Mapped["LegalEntity"] = relationship(back_populates="incomes")

    @property
    def iva_amount(self) -> Decimal:
        if self.operation_type in NO_IVA_OPERATIONS:
            return Decimal("0.00")
        return money(self.base_amount * self.iva_rate / 100)

    @property
    def irpf_withholding_amount(self) -> Decimal:
        return money(self.base_amount * self.irpf_withholding_rate / 100)

    @property
    def total_amount(self) -> Decimal:
        return self.base_amount + self.iva_amount - self.irpf_withholding_amount

    @property
    def is_foreign(self) -> bool:
        return self.currency not in (None, Currency.EUR)

    # The same three figures in the invoice currency, for the PDF only: None for a euro income. The euro side above is
    # what the reports use, and it can differ from these by a cent because it is rounded from the converted base.
    @property
    def original_iva_amount(self) -> Decimal | None:
        if not self.is_foreign:
            return None
        if self.operation_type in NO_IVA_OPERATIONS:
            return Decimal("0.00")
        return money(self.original_amount * self.iva_rate / 100)

    @property
    def original_irpf_withholding_amount(self) -> Decimal | None:
        if not self.is_foreign:
            return None
        return money(self.original_amount * self.irpf_withholding_rate / 100)

    @property
    def original_total_amount(self) -> Decimal | None:
        if not self.is_foreign:
            return None
        return self.original_amount + self.original_iva_amount - self.original_irpf_withholding_amount
