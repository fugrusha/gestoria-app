import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.eu import has_vat_prefix, is_foreign_eu, normalise_vat
from app.core.money import money
from app.core.operations import OperationType
from app.models.asset import Asset
from app.models.expense import Expense
from app.models.income import Income
from app.schemas.report import (
    IvaRateLine,
    Modelo130Summary,
    Modelo303Summary,
    Modelo349Operator,
    Modelo349ReviewItem,
    Modelo349ReviewReason,
    Modelo349Summary,
    Modelo349Total,
    Modelo390Summary,
)
from app.services.amortization import year_to_date_amortization

QUARTER_MONTHS = {1: (1, 3), 2: (4, 6), 3: (7, 9), 4: (10, 12)}
PAGO_FRACCIONADO_RATE = Decimal("0.20")
DIFFICULT_TO_JUSTIFY_RATE = Decimal("0.05")
DIFFICULT_TO_JUSTIFY_CAP = Decimal("2000.00")


def _quarter_bounds(year: int, quarter: int) -> tuple[date, date]:
    start_month, end_month = QUARTER_MONTHS[quarter]
    start = date(year, start_month, 1)
    end_year, end_month_next = (year, end_month + 1) if end_month < 12 else (year + 1, 1)
    end = date(end_year, end_month_next, 1)
    return start, end


def _load_period(db: Session, entity_id: uuid.UUID, start: date, end: date) -> tuple[list[Income], list[Expense]]:
    """Entries dated in [start, end), the single query path for every report."""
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
    return incomes, expenses


def _asset_amortization(db: Session, entity_id: uuid.UUID, year: int, quarter: int, end: date) -> Decimal:
    """Year-to-date amortization of the entity's assets acquired before `end` (exclusive)."""
    assets = db.scalars(select(Asset).where(Asset.entity_id == entity_id, Asset.acquisition_date < end))
    return sum(
        (
            year_to_date_amortization(
                acquired=asset.acquisition_date,
                cost=asset.acquisition_cost,
                annual_amount=asset.annual_amortization_amount,
                method=asset.amortization_method,
                year=year,
                quarter=quarter,
            )
            for asset in assets
        ),
        Decimal("0.00"),
    )


def _expenses_with_an_asset(db: Session, entity_id: uuid.UUID) -> set[uuid.UUID]:
    """Ids of the entity's gastos that are an asset's invoice. Their price is deducted through the asset's
    amortization, so Modelo 130 must not also count it as a current gasto."""
    return set(db.scalars(select(Asset.expense_id).where(Asset.entity_id == entity_id, Asset.expense_id.is_not(None))))


def _difficult_to_justify_deduction(rendimiento_neto: Decimal) -> Decimal:
    return money(min(max(rendimiento_neto, Decimal("0.00")) * DIFFICULT_TO_JUSTIFY_RATE, DIFFICULT_TO_JUSTIFY_CAP))


def _modelo_130_year_to_date(
    db: Session, entity_id: uuid.UUID, year: int, quarter: int, pagos_trimestres_anteriores: Decimal
) -> Modelo130Summary:
    _, end = _quarter_bounds(year, quarter)
    incomes, expenses = _load_period(db, entity_id, date(year, 1, 1), end)

    ingresos_computables = sum((income.base_amount for income in incomes), Decimal("0.00"))
    amortizaciones = _asset_amortization(db, entity_id, year, quarter, end)
    capitalised = _expenses_with_an_asset(db, entity_id)
    gastos_deducibles = (
        sum((e.deductible_base_amount for e in expenses if e.id not in capitalised), Decimal("0.00")) + amortizaciones
    )
    retenciones_soportadas = sum((income.irpf_withholding_amount for income in incomes), Decimal("0.00"))

    rendimiento_neto = ingresos_computables - gastos_deducibles
    deduccion = _difficult_to_justify_deduction(rendimiento_neto)
    base_pago_fraccionado = max(rendimiento_neto - deduccion, Decimal("0.00"))
    pago_fraccionado = money(base_pago_fraccionado * PAGO_FRACCIONADO_RATE)
    a_ingresar = max(pago_fraccionado - retenciones_soportadas - pagos_trimestres_anteriores, Decimal("0.00"))
    # AEAT's casilla 02 includes the difícil justificación deduction and 03 is 01 minus 02, signed (not floored).
    gastos_casilla_02 = money(gastos_deducibles) + deduccion
    rendimiento_casilla_03 = money(ingresos_computables) - gastos_casilla_02

    return Modelo130Summary(
        period=f"{year}-T{quarter}",
        ingresos_computables=money(ingresos_computables),
        gastos_deducibles=money(gastos_deducibles),
        amortizaciones=money(amortizaciones),
        rendimiento_neto=money(rendimiento_neto),
        deduccion_dificil_justificacion=deduccion,
        gastos_casilla_02=money(gastos_casilla_02),
        rendimiento_casilla_03=money(rendimiento_casilla_03),
        base_pago_fraccionado=money(base_pago_fraccionado),
        pago_fraccionado=pago_fraccionado,
        retenciones_soportadas=money(retenciones_soportadas),
        pagos_trimestres_anteriores=money(pagos_trimestres_anteriores),
        a_ingresar=money(a_ingresar),
    )


def compute_modelo_130(db: Session, entity_id: uuid.UUID, year: int, quarter: int) -> Modelo130Summary:
    """Cumulative year-to-date, like the AEAT form: each earlier quarter's amount to pay is
    recomputed from the ledger and subtracted, not read from what was actually filed."""
    pagos_trimestres_anteriores = Decimal("0.00")
    for q in range(1, quarter):
        pagos_trimestres_anteriores += _modelo_130_year_to_date(
            db, entity_id, year, q, pagos_trimestres_anteriores
        ).a_ingresar
    return _modelo_130_year_to_date(db, entity_id, year, quarter, pagos_trimestres_anteriores)


def _rate_lines(entries: list[tuple[Decimal, Decimal, Decimal]]) -> list[IvaRateLine]:
    """Group (rate, base, cuota) triples by rate, ascending."""
    totals: dict[Decimal, list[Decimal]] = {}
    for rate, base, cuota in entries:
        line = totals.setdefault(rate, [Decimal("0.00"), Decimal("0.00")])
        line[0] += base
        line[1] += cuota
    return [
        IvaRateLine(rate=rate, base=money(base), cuota=money(cuota))
        for rate, (base, cuota) in sorted(totals.items())
    ]


def _sum_bases(entries: list[Income] | list[Expense], operation_type: OperationType) -> Decimal:
    return sum((entry.base_amount for entry in entries if entry.operation_type == operation_type), Decimal("0.00"))


def compute_modelo_303(db: Session, entity_id: uuid.UUID, year: int, quarter: int) -> Modelo303Summary:
    start, end = _quarter_bounds(year, quarter)
    incomes, expenses = _load_period(db, entity_id, start, end)

    devengado = _rate_lines(
        [(i.iva_rate, i.base_amount, i.iva_amount) for i in incomes if i.operation_type == OperationType.TAXABLE]
    )
    soportado = _rate_lines(
        [
            (e.iva_rate, e.base_amount, e.deductible_iva_amount)
            for e in expenses
            if e.operation_type == OperationType.TAXABLE
        ]
    )
    total_devengado = sum((line.cuota for line in devengado), Decimal("0.00"))
    total_soportado = sum((line.cuota for line in soportado), Decimal("0.00"))

    return Modelo303Summary(
        period=f"{year}-T{quarter}",
        devengado=devengado,
        soportado=soportado,
        total_devengado=money(total_devengado),
        total_soportado_base=money(_sum_bases(expenses, OperationType.TAXABLE)),
        total_soportado_deducible=money(total_soportado),
        resultado=money(total_devengado - total_soportado),
        operaciones_exentas=money(_sum_bases(incomes, OperationType.EXEMPT)),
        operaciones_no_sujetas=money(_sum_bases(incomes, OperationType.NON_SUBJECT)),
        inversion_sujeto_pasivo_ingresos=money(_sum_bases(incomes, OperationType.REVERSE_CHARGE)),
        inversion_sujeto_pasivo_gastos=money(_sum_bases(expenses, OperationType.REVERSE_CHARGE)),
    )


def compute_modelo_390(db: Session, entity_id: uuid.UUID, year: int) -> Modelo390Summary:
    trimestres = [compute_modelo_303(db, entity_id, year, quarter) for quarter in QUARTER_MONTHS]

    def roll_up(side: str) -> list[IvaRateLine]:
        return _rate_lines([(line.rate, line.base, line.cuota) for t in trimestres for line in getattr(t, side)])

    def total(field: str) -> Decimal:
        return money(sum((getattr(t, field) for t in trimestres), Decimal("0.00")))

    return Modelo390Summary(
        year=year,
        devengado=roll_up("devengado"),
        soportado=roll_up("soportado"),
        total_devengado=total("total_devengado"),
        total_soportado_base=total("total_soportado_base"),
        total_soportado_deducible=total("total_soportado_deducible"),
        resultado=total("resultado"),
        operaciones_exentas=total("operaciones_exentas"),
        operaciones_no_sujetas=total("operaciones_no_sujetas"),
        inversion_sujeto_pasivo_ingresos=total("inversion_sujeto_pasivo_ingresos"),
        inversion_sujeto_pasivo_gastos=total("inversion_sujeto_pasivo_gastos"),
        trimestres=trimestres,
    )


def _load_incomes(db: Session, entity_id: uuid.UUID, start: date, end: date) -> list[Income]:
    """Incomes issued in [start, end), oldest first (creation order breaks same-day ties)."""
    return list(
        db.scalars(
            select(Income)
            .where(Income.entity_id == entity_id, Income.issue_date >= start, Income.issue_date < end)
            .order_by(Income.issue_date, Income.created_at)
        )
    )


def _load_expenses(db: Session, entity_id: uuid.UUID, start: date, end: date) -> list[Expense]:
    """Gastos dated in [start, end), oldest first (creation order breaks same-day ties)."""
    return list(
        db.scalars(
            select(Expense)
            .where(Expense.entity_id == entity_id, Expense.expense_date >= start, Expense.expense_date < end)
            .order_by(Expense.expense_date, Expense.created_at)
        )
    )


def _classify_intra_eu(
    operation_type: OperationType, country: str | None, tax_id: str | None, qualifying: OperationType
) -> tuple[str, str] | Modelo349ReviewReason | None:
    """Where an entry stands for Modelo 349, the same rule for both keys.

    `qualifying` is the operation type that makes an entry a candidate: non-subject for the services
    provided (key S), reverse charge for the services bought (key I). Returns the (country, normalised
    VAT number) of its operator, the reason it needs the user's attention, or None when it is simply
    not an intra-EU operation (another operation type, or a party in Spain or outside the EU).
    """
    if operation_type != qualifying:
        return None
    if country is None:
        return Modelo349ReviewReason.MISSING_COUNTRY
    if not is_foreign_eu(country):
        return None
    vat_number = normalise_vat(tax_id or "")
    if not vat_number:
        return Modelo349ReviewReason.MISSING_VAT_NUMBER
    if not has_vat_prefix(country, vat_number):
        return Modelo349ReviewReason.VAT_PREFIX_MISMATCH
    return country, vat_number


def _classify_349(income: Income) -> tuple[str, str] | Modelo349ReviewReason | None:
    """Where an income stands for Modelo 349 (services provided, key S)."""
    return _classify_intra_eu(
        income.operation_type, income.client_country, income.client_tax_id, OperationType.NON_SUBJECT
    )


def _classify_349_expense(expense: Expense) -> tuple[str, str] | Modelo349ReviewReason | None:
    """Where a gasto stands for Modelo 349 (services bought, key I)."""
    return _classify_intra_eu(
        expense.operation_type, expense.provider_country, expense.provider_tax_id, OperationType.REVERSE_CHARGE
    )


def compute_modelo_349(db: Session, entity_id: uuid.UUID, year: int, quarter: int) -> Modelo349Summary:
    """EU services provided (key S) and bought (key I) in the quarter, one operator per key and VAT number.

    The quarter is that of the income's issue date and of the gasto's date. Entries that might
    belong but cannot be placed are listed for review and never counted. Every qualifying gasto is
    taken as a service: the app does not tell goods from services.
    """
    start, end = _quarter_bounds(year, quarter)
    operators: dict[tuple[str, str, str], list[Income | Expense]] = {}
    review: list[Modelo349ReviewItem] = []
    for income in _load_incomes(db, entity_id, start, end):
        placed = _classify_349(income)
        if isinstance(placed, tuple):
            operators.setdefault(("S", *placed), []).append(income)
        elif placed is not None:
            review.append(
                Modelo349ReviewItem(
                    source="income",
                    entry_id=income.id,
                    reference=income.invoice_number,
                    date=income.issue_date,
                    party_name=income.client_name,
                    reason=placed,
                )
            )
    for expense in _load_expenses(db, entity_id, start, end):
        placed = _classify_349_expense(expense)
        if isinstance(placed, tuple):
            operators.setdefault(("I", *placed), []).append(expense)
        elif placed is not None:
            review.append(
                Modelo349ReviewItem(
                    source="expense",
                    entry_id=expense.id,
                    reference=expense.invoice_number,
                    date=expense.expense_date,
                    party_name=expense.provider_name,
                    reason=placed,
                )
            )

    operadores = []
    # Services provided (S) before services bought (I), then by country and VAT number.
    for (clave, country, vat_number), entries in sorted(operators.items(), key=lambda item: ("SI".index(item[0][0]), *item[0][1:])):
        base = sum((entry.base_amount for entry in entries), Decimal("0.00"))
        latest = entries[-1]  # the latest entry, as loaded oldest first
        operadores.append(
            Modelo349Operator(
                country=country,
                vat_number=vat_number,
                name=latest.client_name if isinstance(latest, Income) else latest.provider_name,
                clave=clave,
                base=money(base),
                operaciones=len(entries),
                revisar=base <= 0,
            )
        )
    review.sort(key=lambda item: (item.date, item.reference or "", item.source))

    totales = [
        Modelo349Total(
            clave=clave,
            base=money(sum((o.base for o in operadores if o.clave == clave), Decimal("0.00"))),
            operadores=sum(1 for o in operadores if o.clave == clave),
        )
        for clave in ("S", "I")
    ]
    return Modelo349Summary(period=f"{year}-T{quarter}", operadores=operadores, totales=totales, revisar=review)
