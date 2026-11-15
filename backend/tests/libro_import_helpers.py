"""Workbooks for the libro registro import tests: the anonymised sample and single-cell alterations of it.

`tests/fixtures/libro_sample.xlsx` is ContaSimple's own export with names, tax ids and invoice numbers replaced and
every amount, rate, concept, clave, calificación and date pattern kept: 9 incomes (rows 3-11) and 47 gastos (rows
3-49), 7 of them with a cuota one cent below the app's (the 140.50 invoices) and 4 whose Gasto deducible differs from
the base.
"""

import io
from pathlib import Path

import openpyxl

from app.services.libro_registro_import import EXPENSE_ATTRIBUTES, INCOME_ATTRIBUTES

FIXTURE = Path(__file__).parent / "fixtures" / "libro_sample.xlsx"

INCOMES, EXPENSES = "EXPEDIDAS_INGRESOS", "RECIBIDAS_GASTOS"
_ATTRIBUTES = {INCOMES: INCOME_ATTRIBUTES, EXPENSES: EXPENSE_ATTRIBUTES}

# The 140.50 invoices of Expreshub (here "Taller Ejemplo SL."): rows whose cuota is 29.50 where the app computes 29.51.
ONE_CENT_ROWS = [5, 11, 18, 24, 31, 37, 42]
# The gastos whose Gasto deducible is not the base: 38 is a cent below, 39, 43 and 44 are above.
DEDUCTIBLE_ROWS = [38, 39, 43, 44]
INCOME_ROWS = list(range(3, 12))
EXPENSE_ROWS = list(range(3, 50))


def sample_bytes() -> bytes:
    return FIXTURE.read_bytes()


def altered(changes: dict[tuple[str, int, str], object] | None = None, *, drop_sheet: str | None = None) -> bytes:
    """The sample with some cells replaced: `{(sheet, row, attribute): value}`; None empties the cell."""
    workbook = openpyxl.load_workbook(FIXTURE)
    for (sheet, row, attribute), value in (changes or {}).items():
        workbook[sheet].cell(row, _ATTRIBUTES[sheet].index(attribute) + 1).value = value
    if drop_sheet is not None:
        del workbook[drop_sheet]
    output = io.BytesIO()
    workbook.save(output)
    return output.getvalue()


def header_only() -> bytes:
    workbook = openpyxl.load_workbook(FIXTURE)
    for sheet in (INCOMES, EXPENSES):
        workbook[sheet].delete_rows(3, workbook[sheet].max_row)
    output = io.BytesIO()
    workbook.save(output)
    return output.getvalue()


def truncated(incomes: int, expenses: int) -> bytes:
    """The first `incomes` and `expenses` data rows of the sample."""
    workbook = openpyxl.load_workbook(FIXTURE)
    for sheet, keep in ((INCOMES, incomes), (EXPENSES, expenses)):
        workbook[sheet].delete_rows(3 + keep, workbook[sheet].max_row)
    output = io.BytesIO()
    workbook.save(output)
    return output.getvalue()


def with_copied_expense(source_row: int, target_row: int = 50) -> bytes:
    """The sample with gasto `source_row` copied into the empty row below the last one."""
    workbook = openpyxl.load_workbook(FIXTURE)
    sheet = workbook[EXPENSES]
    for column in range(1, len(EXPENSE_ATTRIBUTES) + 1):
        sheet.cell(target_row, column).value = sheet.cell(source_row, column).value
    output = io.BytesIO()
    workbook.save(output)
    return output.getvalue()
