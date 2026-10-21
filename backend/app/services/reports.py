import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.expense import Expense
from app.models.income import Income
from app.schemas.report import Modelo130Summary, Modelo303Summary

QUARTER_MONTHS = {1: (1, 3), 2: (4, 6), 3: (7, 9), 4: (10, 12)}
PAGO_FRACCIONADO_RATE = Decimal("0.20")


def _quarter_bounds(year: int, quarter: int) -> tuple[date, date]:
    start_month, end_month = QUARTER_MONTHS[quarter]
    start = date(year, start_month, 1)
    end_year, end_month_next = (year, end_month + 1) if end_month < 12 else (year + 1, 1)
    end = date(end_year, end_month_next, 1)
    return start, end


def compute_modelo_130(db: Session, entity_id: uuid.UUID, year: int, quarter: int) -> Modelo130Summary:
    start, end = _quarter_bounds(year, quarter)

    incomes = list(
        db.scalars(
            select(Income).where(
                Income.entity_id == entity_id,
                Income.issue_date >= start,
                Income.issue_date < end,
            )
        )
    )
    expenses = list(
        db.scalars(
            select(Expense).where(
                Expense.entity_id == entity_id,
                Expense.expense_date >= start,
                Expense.expense_date < end,
            )
        )
    )

    ingresos_computables = sum((income.base_amount for income in incomes), Decimal("0.00"))
    gastos_deducibles = sum((expense.deductible_base_amount for expense in expenses), Decimal("0.00"))
    retenciones_soportadas = sum((income.irpf_withholding_amount for income in incomes), Decimal("0.00"))

    rendimiento_neto = ingresos_computables - gastos_deducibles
    pago_fraccionado = max(rendimiento_neto, Decimal("0.00")) * PAGO_FRACCIONADO_RATE
    a_ingresar = max(pago_fraccionado - retenciones_soportadas, Decimal("0.00"))

    return Modelo130Summary(
        period=f"{year}-T{quarter}",
        ingresos_computables=ingresos_computables.quantize(Decimal("0.01")),
        gastos_deducibles=gastos_deducibles.quantize(Decimal("0.01")),
        rendimiento_neto=rendimiento_neto.quantize(Decimal("0.01")),
        pago_fraccionado=pago_fraccionado.quantize(Decimal("0.01")),
        retenciones_soportadas=retenciones_soportadas.quantize(Decimal("0.01")),
        a_ingresar=a_ingresar.quantize(Decimal("0.01")),
    )


def compute_modelo_303(db: Session, entity_id: uuid.UUID, year: int, quarter: int) -> Modelo303Summary:
    start, end = _quarter_bounds(year, quarter)

    incomes = list(
        db.scalars(
            select(Income).where(
                Income.entity_id == entity_id,
                Income.issue_date >= start,
                Income.issue_date < end,
            )
        )
    )
    expenses = list(
        db.scalars(
            select(Expense).where(
                Expense.entity_id == entity_id,
                Expense.expense_date >= start,
                Expense.expense_date < end,
            )
        )
    )

    iva_repercutido = sum((income.iva_amount for income in incomes), Decimal("0.00"))
    iva_soportado = sum((expense.iva_amount for expense in expenses), Decimal("0.00"))

    return Modelo303Summary(
        period=f"{year}-T{quarter}",
        iva_repercutido=iva_repercutido.quantize(Decimal("0.01")),
        iva_soportado=iva_soportado.quantize(Decimal("0.01")),
        resultado=(iva_repercutido - iva_soportado).quantize(Decimal("0.01")),
    )
