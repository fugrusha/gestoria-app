"""Brings the rows of a libro registro file into an entity's ledger and reports what that does.

`libro_registro_import.py` reads and maps without a database; this module matches the mapped rows against what the
entity already holds, links contacts, saves the new rows and reconciles the resulting ledger with the file's own
totals. A dry run and a real run follow the same path: the new rows are inserted in the transaction, the reports
(`compute_modelo_130` and `compute_modelo_303`, the same code as the screens) are computed on them, and then the
transaction is rolled back (dry run) or committed (real run). The server keeps nothing between the two calls.
"""

import uuid
from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.eu import normalise_vat
from app.core.money import money
from app.core.operations import OperationType
from app.models.contact import Contact
from app.models.entity import LegalEntity
from app.models.expense import Expense
from app.models.income import Income
from app.schemas.libro_registro_import import (
    ImportCounts,
    ImportDifferentRow,
    ImportRowError,
    ImportRowWarning,
    ImportSheetCounts,
    LibroImportReport,
    ReconciliationCause,
    ReconciliationFigure,
    ReconciliationKey,
    ReconciliationQuarter,
    ReconciliationRow,
)
from app.services.libro_registro_import import (
    EXPENSES,
    INCOMES,
    FileRow,
    Issue,
    MappedExpense,
    MappedIncome,
    ReadBook,
    entity_nif_warning,
    map_expense,
    map_income,
    quarter_of,
    read_libro_registro,
)
from app.services.reports import compute_modelo_130, compute_modelo_303

ZERO = Decimal("0.00")


@dataclass
class _Plan:
    """The rows of a file that have no error, sorted into what the ledger already holds and what is new."""

    new_incomes: list[MappedIncome] = field(default_factory=list)
    new_expenses: list[MappedExpense] = field(default_factory=list)
    present_incomes: int = 0
    present_expenses: int = 0
    different: list[ImportDifferentRow] = field(default_factory=list)
    different_mapped: list[MappedIncome] = field(default_factory=list)
    mapped_incomes: list[MappedIncome] = field(default_factory=list)
    mapped_expenses: list[MappedExpense] = field(default_factory=list)
    warnings: list[Issue] = field(default_factory=list)


def _tax_key(tax_id: str | None) -> str:
    return normalise_vat(tax_id or "")


# --- what the entity already holds (task 3.1) ---


def _expense_key(day: date, tax_id: str | None, number: str | None, base: Decimal) -> tuple[date, str, str, Decimal]:
    return day, _tax_key(tax_id), (number or "").strip(), money(base)


def _plan(db: Session, entity: LegalEntity, rows_ok: tuple[list[FileRow], list[FileRow]]) -> _Plan:
    plan = _Plan()
    income_rows, expense_rows = rows_ok

    existing_incomes = {i.invoice_number: i for i in db.scalars(select(Income).where(Income.entity_id == entity.id))}
    # A multiset: the ledger holding m copies of a gasto and the file k of them, max(0, k - m) are new.
    held = Counter(
        _expense_key(e.expense_date, e.provider_tax_id, e.invoice_number, e.base_amount)
        for e in db.scalars(select(Expense).where(Expense.entity_id == entity.id))
    )

    for row in income_rows:
        mapped, warnings = map_income(row)
        plan.mapped_incomes.append(mapped)
        plan.warnings.extend(warnings)
        current = existing_incomes.get(mapped.invoice_number)
        if current is None:
            plan.new_incomes.append(mapped)
            continue
        disagreements: list[str] = []
        if current.client_name.strip() != mapped.client_name or _tax_key(current.client_tax_id) != _tax_key(
            mapped.client_tax_id
        ):
            disagreements.append("client")
        if money(current.base_amount) != mapped.base_amount:
            disagreements.append("base")
        if current.issue_date != mapped.issue_date:
            disagreements.append("date")
        if disagreements:
            plan.different_mapped.append(mapped)
            plan.different.append(
                ImportDifferentRow(
                    sheet=INCOMES, row=row.row, number=row.number, name=row.name, fields=disagreements  # type: ignore[arg-type]
                )
            )
        else:
            plan.present_incomes += 1

    for row in expense_rows:
        mapped_expense, warnings = map_expense(row)
        plan.mapped_expenses.append(mapped_expense)
        plan.warnings.extend(warnings)
        key = _expense_key(
            mapped_expense.expense_date, mapped_expense.provider_tax_id, mapped_expense.invoice_number, mapped_expense.base_amount
        )
        if held[key] > 0:
            held[key] -= 1
            plan.present_expenses += 1
        else:
            plan.new_expenses.append(mapped_expense)
    return plan


# --- contacts (task 3.2) ---


def _contacts_by_tax_id(db: Session, entity: LegalEntity) -> dict[str, uuid.UUID]:
    """Tax id -> contact, only where exactly one contact of the entity has it."""
    found: dict[str, list[uuid.UUID]] = {}
    for contact in db.scalars(select(Contact).where(Contact.entity_id == entity.id)):
        key = _tax_key(contact.tax_id)
        if key:
            found.setdefault(key, []).append(contact.id)
    return {key: ids[0] for key, ids in found.items() if len(ids) == 1}


def _income_from(entity: LegalEntity, mapped: MappedIncome, contacts: dict[str, uuid.UUID]) -> Income:
    return Income(
        entity_id=entity.id,
        contact_id=contacts.get(_tax_key(mapped.client_tax_id)),
        invoice_number=mapped.invoice_number,
        issue_date=mapped.issue_date,
        client_name=mapped.client_name,
        client_tax_id=mapped.client_tax_id,
        client_country=mapped.client_country,
        base_amount=mapped.base_amount,
        iva_rate=mapped.iva_rate,
        irpf_withholding_rate=mapped.irpf_withholding_rate,
        operation_type=mapped.operation_type,
        category=mapped.category,
    )


def _expense_from(entity: LegalEntity, mapped: MappedExpense, contacts: dict[str, uuid.UUID]) -> Expense:
    return Expense(
        entity_id=entity.id,
        contact_id=contacts.get(_tax_key(mapped.provider_tax_id)),
        category=mapped.category,
        provider_name=mapped.provider_name,
        provider_tax_id=mapped.provider_tax_id,
        provider_country=mapped.provider_country,
        invoice_number=mapped.invoice_number,
        invoice_type=mapped.invoice_type,
        expense_date=mapped.expense_date,
        base_amount=mapped.base_amount,
        iva_rate=mapped.iva_rate,
        deductible_percentage=mapped.deductible_percentage,
        operation_type=mapped.operation_type,
    )


# --- the reconciliation (task 3.3) ---


def _ref(mapped: MappedIncome | MappedExpense, sheet, cause: ReconciliationCause) -> ReconciliationRow:
    return ReconciliationRow(sheet=sheet, row=mapped.row.row, number=mapped.row.number, name=mapped.row.name, cause=cause)


def _quarters_in(plan: _Plan) -> list[tuple[int, int]]:
    return sorted({m.file_period for m in plan.mapped_incomes} | {m.file_period for m in plan.mapped_expenses})


def _figure(
    key: ReconciliationKey, rate: Decimal | None, file: Decimal, app: Decimal, explained: Callable[[], list[ReconciliationRow]]
) -> ReconciliationFigure:
    difference = money(app) - money(file)
    return ReconciliationFigure(
        key=key,
        rate=rate,
        file=money(file),
        app=money(app),
        difference=difference,
        rows=explained() if difference != 0 else [],
    )


def _reconcile(db: Session, entity: LegalEntity, plan: _Plan, year: int, quarter: int) -> ReconciliationQuarter:
    period = (year, quarter)
    incomes = [m for m in plan.mapped_incomes if m.file_period[0] == year]
    expenses = [m for m in plan.mapped_expenses if m.file_period[0] == year]

    def by_date_in_period(m: MappedIncome | MappedExpense) -> bool:
        day = m.issue_date if isinstance(m, MappedIncome) else m.expense_date
        return quarter_of(day) == period

    def straddles(m: MappedIncome | MappedExpense, until_quarter: bool) -> bool:
        """The file and the date put the row on different sides of the period (or of the year to date)."""
        day = m.issue_date if isinstance(m, MappedIncome) else m.expense_date
        if until_quarter:
            in_file = m.file_period[0] == year and m.file_period[1] <= quarter
            in_date = day.year == year and quarter_of(day)[1] <= quarter
            return in_file != in_date
        return (m.file_period == period) != by_date_in_period(m)

    # --- Modelo 130, year to date ---
    m130 = compute_modelo_130(db, entity.id, year, quarter)
    file_ingresos = sum((m.file_ingreso for m in incomes if m.file_period[1] <= quarter), ZERO)
    file_gastos = sum((m.file_gasto_deducible for m in expenses if m.file_period[1] <= quarter), ZERO)

    def explain_ingresos() -> list[ReconciliationRow]:
        rows = [_ref(m, INCOMES, ReconciliationCause.PERIOD_DIFFERS) for m in plan.mapped_incomes if straddles(m, True)]
        rows += [
            _ref(m, INCOMES, ReconciliationCause.DIFFERENT)
            for m in plan.different_mapped
            if m.file_period[0] == year and m.file_period[1] <= quarter
        ]
        return rows

    def explain_gastos() -> list[ReconciliationRow]:
        rows = [_ref(m, EXPENSES, ReconciliationCause.PERIOD_DIFFERS) for m in plan.mapped_expenses if straddles(m, True)]
        rows += [
            _ref(m, EXPENSES, ReconciliationCause.DEDUCTIBLE_ROUNDED)
            for m in expenses
            if m.file_period[1] <= quarter and m.row["gasto_deducible"] is not None and _rounded(m)
        ]
        return rows

    figures = [
        _figure(ReconciliationKey.INGRESOS_COMPUTABLES, None, file_ingresos, m130.ingresos_computables, explain_ingresos),
        _figure(ReconciliationKey.GASTOS_DEDUCIBLES, None, file_gastos, m130.gastos_deducibles, explain_gastos),
    ]

    # --- Modelo 303, the quarter, by rate ---
    m303 = compute_modelo_303(db, entity.id, year, quarter)
    file_devengado: dict[Decimal, list[Decimal]] = {}
    file_soportado: dict[Decimal, list[Decimal]] = {}
    for m in incomes:
        if m.file_period == period and m.operation_type == OperationType.TAXABLE:
            line = file_devengado.setdefault(m.iva_rate, [ZERO, ZERO])
            line[0] += m.base_amount
            line[1] += m.file_cuota
    for e in expenses:
        if e.file_period == period and e.operation_type == OperationType.TAXABLE:
            line = file_soportado.setdefault(e.iva_rate, [ZERO, ZERO])
            line[0] += e.base_amount
            line[1] += e.file_cuota_deducible

    for side, file_lines, app_lines, base_key, cuota_key in (
        ("devengado", file_devengado, m303.devengado, ReconciliationKey.DEVENGADO_BASE, ReconciliationKey.DEVENGADO_CUOTA),
        ("soportado", file_soportado, m303.soportado, ReconciliationKey.SOPORTADO_BASE, ReconciliationKey.SOPORTADO_CUOTA),
    ):
        app_by_rate = {line.rate: line for line in app_lines}
        sheet, mapped_rows = (INCOMES, incomes) if side == "devengado" else (EXPENSES, expenses)
        for rate in sorted(set(file_lines) | set(app_by_rate)):
            file_base, file_cuota = file_lines.get(rate, [ZERO, ZERO])
            line = app_by_rate.get(rate)
            app_base, app_cuota = (line.base, line.cuota) if line else (ZERO, ZERO)

            def explain(cuota: bool, rate=rate, sheet=sheet, mapped_rows=mapped_rows) -> list[ReconciliationRow]:
                rows = [
                    _ref(m, sheet, ReconciliationCause.PERIOD_DIFFERS)
                    for m in (plan.mapped_incomes if sheet == INCOMES else plan.mapped_expenses)
                    if m.iva_rate == rate and m.operation_type == OperationType.TAXABLE and straddles(m, False)
                ]
                if sheet == INCOMES:
                    rows += [
                        _ref(m, sheet, ReconciliationCause.DIFFERENT)
                        for m in plan.different_mapped
                        if m.file_period == period and m.iva_rate == rate
                    ]
                if cuota:
                    rows += [
                        _ref(m, sheet, ReconciliationCause.CUOTA_DIFFERS)
                        for m in mapped_rows
                        if m.file_period == period and m.iva_rate == rate and m.operation_type == OperationType.TAXABLE and _cuota_differs(m)
                    ]
                return rows

            figures.append(_figure(base_key, rate, file_base, app_base, lambda explain=explain: explain(False)))
            figures.append(_figure(cuota_key, rate, file_cuota, app_cuota, lambda explain=explain: explain(True)))

    return ReconciliationQuarter(
        year=year, quarter=quarter, matches=all(f.difference == 0 for f in figures), figures=figures
    )


def _cuota_differs(mapped: MappedIncome | MappedExpense) -> bool:
    if isinstance(mapped, MappedIncome):
        return money(mapped.base_amount * mapped.iva_rate / 100) != mapped.file_cuota
    file_cuota = mapped.row["cuota_soportada"] or ZERO
    return money(mapped.base_amount * mapped.iva_rate / 100) != file_cuota


def _rounded(mapped: MappedExpense) -> bool:
    return money(mapped.base_amount * mapped.deductible_percentage / 100) != mapped.file_gasto_deducible


# --- the report ---


def _warning_models(entries: list[Issue]) -> list[ImportRowWarning]:
    return [
        ImportRowWarning(sheet=i.sheet, row=i.row, reason=i.reason, number=i.number, name=i.name)  # type: ignore[arg-type]
        for i in entries
    ]


def run_import(
    db: Session, entity: LegalEntity, content: bytes, file_name: str | None, dry_run: bool
) -> LibroImportReport:
    """Reads `content` and returns the report; with `dry_run` false and no error, saves the new rows.

    Raises `FileTooLarge` or `NotALibroWorkbook` (nothing read) and re-raises anything else after a rollback, so a
    failure while saving leaves no row.
    """
    book: ReadBook = read_libro_registro(content)
    errors = [
        ImportRowError(sheet=i.sheet, row=i.row, reason=i.reason, number=i.number, name=i.name)  # type: ignore[arg-type]
        for i in book.errors
    ]
    bad = {(i.sheet, i.row) for i in book.errors}
    clean = (
        [r for r in book.incomes if (INCOMES, r.row) not in bad],
        [r for r in book.expenses if (EXPENSES, r.row) not in bad],
    )

    try:
        plan = _plan(db, entity, clean)
        warnings = [w for w in [entity_nif_warning(file_name, entity.nif)] if w is not None] + plan.warnings

        reconciliation: list[ReconciliationQuarter] = []
        saved = False
        if not errors:
            contacts = _contacts_by_tax_id(db, entity)
            db.add_all(_income_from(entity, m, contacts) for m in plan.new_incomes)
            db.add_all(_expense_from(entity, m, contacts) for m in plan.new_expenses)
            db.flush()
            reconciliation = [_reconcile(db, entity, plan, year, quarter) for year, quarter in _quarters_in(plan)]
            if dry_run:
                db.rollback()
            else:
                db.commit()
                saved = True
    except Exception:
        db.rollback()
        raise

    return LibroImportReport(
        dry_run=dry_run,
        saved=saved,
        counts=ImportCounts(
            ingresos=ImportSheetCounts(
                read=len(book.incomes),
                new=len(plan.new_incomes),
                already_present=plan.present_incomes,
                different=len(plan.different),
            ),
            gastos=ImportSheetCounts(
                read=len(book.expenses), new=len(plan.new_expenses), already_present=plan.present_expenses, different=0
            ),
        ),
        errors=errors,
        warnings=_warning_models(warnings),
        different=plan.different,
        reconciliation=reconciliation,
    )

