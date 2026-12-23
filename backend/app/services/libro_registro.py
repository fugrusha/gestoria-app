"""The unified libro registro (AEAT type `T`) of one entity for a year to date, derived from the ledgers.

Three layers (`openspec/changes/add-libro-registro-export/design.md`): this module turns ledgers into typed rows plus a list of what cannot be
placed (no library involved); `libro_registro_workbook.py` writes the rows as an `.xlsx`. Nothing here stores
anything: the quarter, the identification of the other party, the clave, the qualification, the flags and the
receipt number are all computed on request. An entry with a review reason yields no row, so a file is either
complete or not built.
"""

import calendar
import re
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.eu import HOME_COUNTRY, has_vat_prefix, is_foreign_eu, normalise_vat
from app.core.invoice_types import InvoiceType
from app.core.libro_registro import (
    ACTIVITY_CODE_LENGTH,
    ACTIVITY_TYPE_LENGTH,
    CLAVE_EU_ACQUISITION,
    CLAVE_GENERAL,
    DEPRECIATION_CONCEPT,
    EPIGRAFE_MAX,
    EXPENSE_CONCEPT_BY_ACCOUNT,
    EXPENSE_NUMBER_MAX,
    ID_TYPE_EU_VAT,
    ID_TYPE_OTHER_DOCUMENT,
    IDENTIFIER_MAX,
    INCOME_CONCEPT_BY_ACCOUNT,
    INCOME_INVOICE_TYPE,
    INCOME_NUMBER_MAX,
    INVOICE_TYPE_ACCOUNTING_ENTRY,
    NAME_MAX,
    QUALIFICATION_NON_SUBJECT,
    QUALIFICATION_REVERSE_CHARGE,
    QUALIFICATION_TAXABLE,
    SIMPLIFIED_INVOICE_LIMIT,
)
from app.core.money import money
from app.core.operations import OperationType
from app.models.asset import Asset
from app.models.entity import LegalEntity
from app.models.expense import Expense
from app.models.income import Income
from app.schemas.libro_registro import (
    LibroRegistroPreview,
    LibroReviewItem,
    LibroReviewReason,
    LibroRowCounts,
)
from app.schemas.report import Modelo130Summary
from app.services.amortization import year_to_date_amortization

ZERO = Decimal("0.00")
_SPANISH_NIF = re.compile(r"^[A-Z0-9]{9}$")


# --- the other party ---


@dataclass(frozen=True)
class Identification:
    """The three NIF columns: `tipo` and `pais` are empty for a Spanish party."""

    tipo: str | None
    pais: str | None
    id: str


def identify_party(
    country: str | None, tax_id: str | None
) -> tuple[Identification | None, list[LibroReviewReason]]:
    """How AEAT wants a client or provider identified (LSI validation 2), or why it cannot be.

    A Spanish party goes by its NIF with spaces, dots and hyphens removed; an EU party other than Spain by type
    02 and its VAT number; anyone else by type 06, the country code and the identifier as typed. A missing
    country is never inferred from the tax id, and nothing is truncated.
    """
    reasons: list[LibroReviewReason] = []
    typed = (tax_id or "").strip()
    if not typed:
        reasons.append(LibroReviewReason.MISSING_TAX_ID)
    if country is None:
        reasons.append(LibroReviewReason.MISSING_COUNTRY)
    if reasons or country is None:
        return None, reasons

    if country == HOME_COUNTRY:
        cleaned = normalise_vat(typed)
        if not _SPANISH_NIF.match(cleaned):
            return None, [LibroReviewReason.INVALID_TAX_ID]
        return Identification(tipo=None, pais=None, id=cleaned), []

    if is_foreign_eu(country):
        cleaned = normalise_vat(typed)
        if not has_vat_prefix(country, cleaned):
            return None, [LibroReviewReason.VAT_PREFIX_MISMATCH]
        if len(cleaned) > IDENTIFIER_MAX:
            return None, [LibroReviewReason.TAX_ID_TOO_LONG]
        return Identification(tipo=ID_TYPE_EU_VAT, pais=None, id=cleaned), []

    if len(typed) > IDENTIFIER_MAX:
        return None, [LibroReviewReason.TAX_ID_TOO_LONG]
    return Identification(tipo=ID_TYPE_OTHER_DOCUMENT, pais=country, id=typed), []


# --- rows ---


@dataclass(frozen=True)
class Activity:
    """The entity's activity, repeated on every row. Raw values: problems are review items, not rows left out."""

    codigo: str | None
    tipo: str | None
    epigrafe: str | None


@dataclass(frozen=True)
class IncomeRow:
    """One row of EXPEDIDAS_INGRESOS, fields named after AEAT's columns."""

    ejercicio: int
    periodo: str
    actividad: Activity
    tipo_factura: str
    concepto: str
    ingreso_computable: Decimal
    fecha_expedicion: date
    numero: str
    identificacion: Identification
    nombre: str
    clave: str
    calificacion: str
    total_factura: Decimal
    base_imponible: Decimal
    tipo_iva: Decimal
    cuota_iva: Decimal
    tipo_retencion: Decimal | None
    importe_retenido: Decimal | None


@dataclass(frozen=True)
class ExpenseRow:
    """One row of RECIBIDAS_GASTOS: an invoice, or an asset's amortization for a quarter (type SF)."""

    ejercicio: int
    periodo: str
    actividad: Activity
    tipo_factura: str
    concepto: str | None
    gasto_deducible: Decimal | None
    fecha_expedicion: date
    numero_factura: str | None
    fecha_recepcion: date
    numero_recepcion: str
    identificacion: Identification | None
    nombre: str | None
    clave: str
    bien_inversion: str
    inversion_sujeto_pasivo: str
    deducible_periodo_posterior: str
    total_factura: Decimal
    base_imponible: Decimal
    tipo_iva: Decimal
    cuota_soportada: Decimal
    cuota_deducible: Decimal


@dataclass(frozen=True)
class LibroBook:
    year: int
    quarter: int
    income_rows: list[IncomeRow]
    invoice_rows: list[ExpenseRow]
    amortization_rows: list[ExpenseRow]
    review: list[LibroReviewItem] = field(default_factory=list)

    @property
    def expense_rows(self) -> list[ExpenseRow]:
        """The whole expense sheet: invoices in date order, then the amortization rows."""
        return [*self.invoice_rows, *self.amortization_rows]

    @property
    def ready(self) -> bool:
        return not self.review

    @property
    def ingresos_computables(self) -> Decimal:
        return money(sum((row.ingreso_computable for row in self.income_rows), ZERO))

    @property
    def gastos_deducibles(self) -> Decimal:
        return money(sum((row.gasto_deducible or ZERO for row in self.expense_rows), ZERO))


def _quarter_of(day: date) -> int:
    return (day.month - 1) // 3 + 1


def _period(day: date) -> str:
    return f"{_quarter_of(day)}T"


def quarter_end(year: int, quarter: int) -> date:
    last_month = quarter * 3
    return date(year, last_month, calendar.monthrange(year, last_month)[1])


def _truncate(name: str) -> str:
    return name[:NAME_MAX]


def _clean(text: str | None) -> str | None:
    text = (text or "").strip()
    return text or None


# --- entity ---


def _entity_reasons(entity: LegalEntity) -> list[LibroReviewReason]:
    code, kind, epigrafe = _clean(entity.activity_code), _clean(entity.activity_type), _clean(entity.iae_epigrafe)
    reasons: list[LibroReviewReason] = []
    if (
        code is None
        or kind is None
        or epigrafe is None
        or len(code) != ACTIVITY_CODE_LENGTH
        or len(kind) != ACTIVITY_TYPE_LENGTH
    ):
        reasons.append(LibroReviewReason.ENTITY_ACTIVITY_MISSING)
    if epigrafe is not None and len(epigrafe) > EPIGRAFE_MAX:
        reasons.append(LibroReviewReason.ENTITY_EPIGRAFE_INVALID)
    return reasons


def _activity(entity: LegalEntity) -> Activity:
    return Activity(
        codigo=_clean(entity.activity_code), tipo=_clean(entity.activity_type), epigrafe=_clean(entity.iae_epigrafe)
    )


# --- incomes ---


def _derive_income(income: Income, activity: Activity) -> tuple[IncomeRow | None, list[LibroReviewReason]]:
    reasons: list[LibroReviewReason] = []
    if len(income.invoice_number) > INCOME_NUMBER_MAX:
        reasons.append(LibroReviewReason.NUMBER_TOO_LONG)
    if income.operation_type == OperationType.EXEMPT:
        # AEAT wants the article (E1 to E6) and the app does not store it.
        reasons.append(LibroReviewReason.EXEMPT_CAUSE_UNKNOWN)
    identification, id_reasons = identify_party(income.client_country, income.client_tax_id)
    reasons.extend(id_reasons)
    if reasons or identification is None:
        return None, reasons

    match income.operation_type:
        case OperationType.TAXABLE:
            calificacion, tipo_iva = QUALIFICATION_TAXABLE, money(income.iva_rate)
        case OperationType.REVERSE_CHARGE:
            calificacion, tipo_iva = QUALIFICATION_REVERSE_CHARGE, ZERO
        case _:
            calificacion, tipo_iva = QUALIFICATION_NON_SUBJECT, ZERO

    base = money(income.base_amount)
    cuota = money(income.iva_amount)
    withheld = income.irpf_withholding_rate > 0
    return (
        IncomeRow(
            ejercicio=income.issue_date.year,
            periodo=_period(income.issue_date),
            actividad=activity,
            tipo_factura=income.rectification_code.value if income.rectification_code else INCOME_INVOICE_TYPE,
            concepto=INCOME_CONCEPT_BY_ACCOUNT[income.category],
            ingreso_computable=base,
            fecha_expedicion=income.issue_date,
            numero=income.invoice_number,
            identificacion=identification,
            nombre=_truncate(income.client_name),
            clave=CLAVE_GENERAL,
            calificacion=calificacion,
            total_factura=base + cuota,
            base_imponible=base,
            tipo_iva=tipo_iva,
            cuota_iva=cuota,
            tipo_retencion=money(income.irpf_withholding_rate) if withheld else None,
            importe_retenido=money(income.irpf_withholding_amount) if withheld else None,
        ),
        [],
    )


# --- gastos ---


def _derive_expense(
    expense: Expense, activity: Activity, receipt_number: int, is_investment: bool
) -> tuple[ExpenseRow | None, list[LibroReviewReason]]:
    reasons: list[LibroReviewReason] = []
    number = _clean(expense.invoice_number)
    if number is not None and len(number) > EXPENSE_NUMBER_MAX:
        reasons.append(LibroReviewReason.NUMBER_TOO_LONG)
    identification, id_reasons = identify_party(expense.provider_country, expense.provider_tax_id)
    reasons.extend(id_reasons)
    if expense.invoice_type == InvoiceType.F2:
        # AEAT forces the deductible cuota of a simplified invoice to zero and refuses one over EUR 3,000.
        if expense.deductible_iva_amount > 0:
            reasons.append(LibroReviewReason.SIMPLIFIED_WITH_IVA)
        if expense.total_amount > SIMPLIFIED_INVOICE_LIMIT:
            reasons.append(LibroReviewReason.SIMPLIFIED_OVER_LIMIT)
    if reasons or identification is None:
        return None, reasons

    reverse_charge = expense.operation_type == OperationType.REVERSE_CHARGE
    eu_acquisition = reverse_charge and is_foreign_eu(expense.provider_country)
    taxable = expense.operation_type == OperationType.TAXABLE
    base = money(expense.base_amount)
    cuota = money(expense.iva_amount)

    # A gasto an asset points at is deducted only through the asset's amortization; one that is 0 % deductible
    # is not deducted at all, and AEAT wants no concept on such a row (LSI validation 13).
    deductible = not is_investment and expense.deductible_percentage != 0
    return (
        ExpenseRow(
            ejercicio=expense.expense_date.year,
            periodo=_period(expense.expense_date),
            actividad=activity,
            tipo_factura=expense.invoice_type.value,
            concepto=EXPENSE_CONCEPT_BY_ACCOUNT[expense.category] if deductible else None,
            gasto_deducible=money(expense.deductible_base_amount) if deductible else None,
            fecha_expedicion=expense.expense_date,
            numero_factura=number,
            fecha_recepcion=expense.expense_date,
            numero_recepcion=str(receipt_number),
            identificacion=identification,
            nombre=_truncate(expense.provider_name),
            clave=CLAVE_EU_ACQUISITION if eu_acquisition else CLAVE_GENERAL,
            bien_inversion="S" if is_investment else "N",
            inversion_sujeto_pasivo="S" if reverse_charge and not eu_acquisition else "N",
            deducible_periodo_posterior="N",
            total_factura=base + cuota,
            base_imponible=base,
            tipo_iva=money(expense.iva_rate) if taxable else ZERO,
            cuota_soportada=cuota,
            cuota_deducible=money(expense.deductible_iva_amount),
        ),
        [],
    )


def _amortization_row(activity: Activity, year: int, quarter: int, amount: Decimal, receipt_number: int) -> ExpenseRow:
    """An asset's amortization of one quarter as an expense row with no provider and no IVA. AEAT's Modelo 130 reads
    depreciation from GY8 rows of this sheet (its bienes sheet is not read), and `base` carries the amount because
    the deductible expense may not exceed the base (LSI validation 13)."""
    day = quarter_end(year, quarter)
    return ExpenseRow(
        ejercicio=year,
        periodo=f"{quarter}T",
        actividad=activity,
        tipo_factura=INVOICE_TYPE_ACCOUNTING_ENTRY,
        concepto=DEPRECIATION_CONCEPT,
        gasto_deducible=amount,
        fecha_expedicion=day,
        numero_factura=None,
        fecha_recepcion=day,
        numero_recepcion=str(receipt_number),
        identificacion=None,
        nombre=None,
        clave=CLAVE_GENERAL,
        bien_inversion="N",
        inversion_sujeto_pasivo="N",
        deducible_periodo_posterior="N",
        total_factura=amount,
        base_imponible=amount,
        tipo_iva=ZERO,
        cuota_soportada=ZERO,
        cuota_deducible=ZERO,
    )


def _amortization_rows(assets: list[Asset], activity: Activity, year: int, quarter: int) -> list[ExpenseRow]:
    """One row per asset per quarter whose year-to-date amortization differs from the quarter before. The change comes
    from `year_to_date_amortization`, so editing an asset rewrites past quarters exactly as Modelo 130 does."""
    changes: list[tuple[date, datetime, str, int, Decimal]] = []
    for asset in assets:
        previous = ZERO
        for q in range(1, quarter + 1):
            year_to_date = year_to_date_amortization(
                acquired=asset.acquisition_date,
                cost=asset.acquisition_cost,
                annual_amount=asset.annual_amortization_amount,
                method=asset.amortization_method,
                year=year,
                quarter=q,
            )
            if year_to_date != previous:
                changes.append(
                    (quarter_end(year, q), asset.created_at or datetime.min, str(asset.id), q, year_to_date - previous)
                )
            previous = year_to_date
    changes.sort(key=lambda change: change[:3])
    return [
        _amortization_row(activity, year, q, amount, number)
        for number, (_, _, _, q, amount) in enumerate(changes, start=1)
    ]


# --- the book ---


def _by_date_then_creation(entries, date_of):
    """Stable, so entries created within the same instant keep the order they were loaded in."""
    return sorted(entries, key=lambda entry: (date_of(entry), entry.created_at or datetime.min))


def build_libro_registro(
    entity: LegalEntity,
    incomes: list[Income],
    expenses: list[Expense],
    assets: list[Asset],
    year: int,
    quarter: int,
) -> LibroBook:
    """Rows and review items for the year to date through `quarter`, from entries already loaded and limited to it.

    Gastos are numbered over the whole list, entries with a review reason included, so a number does not shift when
    the user fixes an entry; amortization rows have a sequence of their own (type SF).
    """
    activity = _activity(entity)
    review: list[tuple[date | None, int, LibroReviewItem]] = []

    for reason in _entity_reasons(entity):
        review.append(
            (None, 0, LibroReviewItem(kind="entity", id=entity.id, number=None, name=entity.name, date=None, reason=reason))
        )

    income_rows: list[IncomeRow] = []
    for income in _by_date_then_creation(incomes, lambda i: i.issue_date):
        row, reasons = _derive_income(income, activity)
        if row is not None:
            income_rows.append(row)
        review.extend(
            (
                income.issue_date,
                1,
                LibroReviewItem(
                    kind="income",
                    id=income.id,
                    number=income.invoice_number,
                    name=income.client_name,
                    date=income.issue_date,
                    reason=reason,
                ),
            )
            for reason in reasons
        )

    with_asset = {asset.expense_id for asset in assets if asset.expense_id is not None}
    invoice_rows: list[ExpenseRow] = []
    for receipt_number, expense in enumerate(_by_date_then_creation(expenses, lambda e: e.expense_date), start=1):
        row, reasons = _derive_expense(expense, activity, receipt_number, expense.id in with_asset)
        if row is not None:
            invoice_rows.append(row)
        review.extend(
            (
                expense.expense_date,
                2,
                LibroReviewItem(
                    kind="expense",
                    id=expense.id,
                    number=_clean(expense.invoice_number),
                    name=expense.provider_name,
                    date=expense.expense_date,
                    reason=reason,
                ),
            )
            for reason in reasons
        )

    review.sort(key=lambda item: (item[0] or date.min, item[1]))  # stable: reasons keep their derivation order
    return LibroBook(
        year=year,
        quarter=quarter,
        income_rows=income_rows,
        invoice_rows=invoice_rows,
        amortization_rows=_amortization_rows(assets, activity, year, quarter),
        review=[item for _, _, item in review],
    )


def load_libro_registro(db: Session, entity: LegalEntity, year: int, quarter: int) -> LibroBook:
    """The book of the entity from 1 January of `year` through the last day of `quarter`. Reads only."""
    start, end = date(year, 1, 1), quarter_end(year, quarter)
    incomes = list(
        db.scalars(
            select(Income)
            .where(Income.entity_id == entity.id, Income.issue_date >= start, Income.issue_date <= end)
            .order_by(Income.issue_date, Income.created_at)
        )
    )
    expenses = list(
        db.scalars(
            select(Expense)
            .where(Expense.entity_id == entity.id, Expense.expense_date >= start, Expense.expense_date <= end)
            .order_by(Expense.expense_date, Expense.created_at)
        )
    )
    assets = list(db.scalars(select(Asset).where(Asset.entity_id == entity.id)))
    return build_libro_registro(entity, incomes, expenses, assets, year, quarter)


def build_preview(book: LibroBook, modelo_130: Modelo130Summary) -> LibroRegistroPreview:
    """What the file would hold and what blocks it, next to Modelo 130's figures for the same period (computed
    independently of the rows, so a difference is a real signal)."""
    return LibroRegistroPreview(
        period=f"{book.year}-T{book.quarter}",
        filas=LibroRowCounts(
            ingresos=len(book.income_rows),
            gastos=len(book.invoice_rows),
            amortizaciones=len(book.amortization_rows),
        ),
        ingresos_computables=book.ingresos_computables,
        gastos_deducibles=book.gastos_deducibles,
        modelo_130_ingresos_computables=modelo_130.ingresos_computables,
        modelo_130_gastos_deducibles=modelo_130.gastos_deducibles,
        ready=book.ready,
        revisar=book.review,
    )
