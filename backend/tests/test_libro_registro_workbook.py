import io
from datetime import date, datetime
from decimal import Decimal

import openpyxl
import pytest
from openpyxl.utils import get_column_letter

from app.core.libro_registro import MAX_FILE_BYTES
from app.core.operations import OperationType
from app.services import libro_registro_workbook as workbook_module
from app.services.libro_registro import build_libro_registro
from app.services.libro_registro_workbook import (
    EXPENSE_COLUMNS,
    INCOME_COLUMNS,
    FileTooLarge,
    build_workbook,
    file_name,
)
from tests.libro_factories import make_asset, make_entity, make_expense, make_income

D = Decimal


def _open(book):
    return openpyxl.load_workbook(io.BytesIO(build_workbook(book)))


def _book(incomes=(), expenses=(), assets=(), quarter=4):
    return build_libro_registro(make_entity(), list(incomes), list(expenses), list(assets), 2026, quarter)


def _headers(sheet, row):
    return {cell.column_letter: cell.value for cell in sheet[row] if cell.value is not None}


# --- sheets and columns ---


def test_the_workbook_has_exactly_aeats_two_sheets_in_order():
    assert _open(_book()).sheetnames == ["EXPEDIDAS_INGRESOS", "RECIBIDAS_GASTOS"]


def test_the_column_tables_span_aeats_columns():
    assert len(INCOME_COLUMNS) == 36  # A to AJ
    assert len(EXPENSE_COLUMNS) == 42  # A to AP
    assert get_column_letter(len(INCOME_COLUMNS)) == "AJ"
    assert get_column_letter(len(EXPENSE_COLUMNS)) == "AP"


def test_income_headers_follow_aeats_order_and_merge_the_groups():
    sheet = _open(_book())["EXPEDIDAS_INGRESOS"]
    top, sub = _headers(sheet, 1), _headers(sheet, 2)
    assert top["A"] == "Autoliquidación" and (sub["A"], sub["B"]) == ("Ejercicio", "Periodo")
    assert top["C"] == "Actividad" and (sub["C"], sub["D"], sub["E"]) == ("Código", "Tipo", "Grupo o Epígrafe del IAE")
    assert top["F"] == "Tipo de\nFactura"
    assert top["G"] == "Concepto de\nIngreso" and top["H"] == "Ingreso\nComputable"
    assert top["K"] == "Identificación de la Factura" and (sub["K"], sub["L"], sub["M"]) == (
        "Serie",
        "Número",
        "Número-Final",
    )
    assert top["N"] == "NIF Destinatario" and sub["P"] == "Identificación"
    assert top["Q"] == "Nombre\nDestinatario" and top["S"] == "Calificación de la\nOperación"
    assert top["AE"] == "Tipo Retención\ndel IRPF" and top["AJ"] == "Referencia Externa"
    merged = {str(r) for r in sheet.merged_cells.ranges}
    assert {"A1:B1", "C1:E1", "K1:M1", "N1:P1", "AA1:AD1", "AH1:AI1", "F1:F2", "AJ1:AJ2"} <= merged


def test_expense_headers_follow_aeats_order_and_merge_the_groups():
    sheet = _open(_book())["RECIBIDAS_GASTOS"]
    top, sub = _headers(sheet, 1), _headers(sheet, 2)
    assert top["H"] == "Gasto deducible" and top["K"] == "Identificación Factura del Expedidor"
    assert (sub["K"], sub["L"]) == ("(Serie-Número)", "Número-Final")
    assert top["M"] == "Fecha\nRecepción" and top["N"] == "Número\nRecepción"
    assert top["P"] == "NIF Expedidor" and top["S"] == "Nombre\nExpedidor" and top["T"] == "Clave de\nOperación"
    assert top["U"] == "Bien de\nInversión" and top["V"] == "Inversión del\nSujeto Pasivo"
    assert top["X"] == "Periodo Deducción" and (sub["X"], sub["Y"]) == ("Ejercicio", "Periodo")
    assert top["Z"] == "Total\nFactura" and top["AD"] == "Cuota\nDeducible"
    assert top["AP"] == "Referencia Externa"
    merged = {str(r) for r in sheet.merged_cells.ranges}
    assert {"A1:B1", "C1:E1", "K1:L1", "P1:R1", "X1:Y1", "AG1:AJ1", "AN1:AO1"} <= merged


def test_an_empty_period_holds_only_the_two_header_rows():
    workbook = _open(_book())
    for sheet in workbook:
        assert sheet.max_row == 2


# --- values ---


def test_an_amount_of_10375_80_holds_exactly_that_value_with_two_decimals():
    income = make_income(base_amount=D("10375.80"))
    sheet = _open(_book(incomes=[income]))["EXPEDIDAS_INGRESOS"]
    for letter in ("H", "U", "V"):
        cell = sheet[f"{letter}3"]
        assert Decimal(repr(cell.value)) == D("10375.80")
        assert cell.number_format == "0.00"
    assert sheet["H3"].data_type == "n"


def test_iva_type_and_cuota_of_zero_are_written_as_zero_not_left_empty():
    sheet = _open(_book(incomes=[make_income()]))["EXPEDIDAS_INGRESOS"]
    assert sheet["W3"].value == 0 and sheet["X3"].value == 0
    assert sheet["W3"].number_format == "0.00"


def test_empty_columns_stay_empty():
    sheet = _open(_book(incomes=[make_income()]))["EXPEDIDAS_INGRESOS"]
    for letter in ("J", "K", "M", "T", "Y", "Z", "AA", "AB", "AE", "AF", "AJ"):
        assert sheet[f"{letter}3"].value is None, letter


def test_a_negative_amount_is_written_with_a_leading_minus_and_two_decimals():
    sheet = _open(_book(incomes=[make_income(base_amount=D("-50.00"))]))["EXPEDIDAS_INGRESOS"]
    assert sheet["H3"].value == -50
    assert sheet["H3"].number_format == "0.00"


def test_dates_are_real_dates_formatted_day_month_year():
    income = make_income(issue_date=date(2026, 2, 5))
    expense = make_expense(expense_date=date(2026, 3, 1))
    workbook = _open(_book(incomes=[income], expenses=[expense]))
    cell = workbook["EXPEDIDAS_INGRESOS"]["I3"]
    assert cell.value == datetime(2026, 2, 5) and cell.number_format == "dd/mm/yyyy"
    gastos = workbook["RECIBIDAS_GASTOS"]
    assert gastos["I3"].value == datetime(2026, 3, 1) and gastos["M3"].value == datetime(2026, 3, 1)
    assert gastos["J3"].value is None


def test_text_cells_are_text_and_the_year_is_a_number():
    income = make_income(invoice_number="260001")
    sheet = _open(_book(incomes=[income]))["EXPEDIDAS_INGRESOS"]
    assert sheet["A3"].value == 2026 and sheet["A3"].data_type == "n"
    assert sheet["L3"].value == "260001" and sheet["L3"].data_type == "s"
    assert (sheet["B3"].value, sheet["C3"].value, sheet["D3"].value, sheet["E3"].value) == ("1T", "A", "05", "763")


def test_income_row_lands_in_the_right_columns():
    income = make_income(base_amount=D("4800.00"), invoice_number="260001", issue_date=date(2026, 1, 31))
    row = _open(_book(incomes=[income]))["EXPEDIDAS_INGRESOS"][3]
    cells = {c.column_letter: c.value for c in row if c.value is not None}
    assert cells == {
        "A": 2026,
        "B": "1T",
        "C": "A",
        "D": "05",
        "E": "763",
        "F": "F1",
        "G": "I01",
        "H": 4800,
        "I": datetime(2026, 1, 31),
        "L": "260001",
        "N": "02",
        "P": "EE102283929",
        "Q": "Spribe OÜ",
        "R": "01",
        "S": "N2",
        "U": 4800,
        "V": 4800,
        "W": 0,
        "X": 0,
    }


def test_expense_row_lands_in_the_right_columns():
    expense = make_expense(
        base_amount=D("139.67"),
        invoice_number="UA30427026",
        expense_date=date(2026, 3, 2),
        provider_name="Apple",
        provider_tax_id="N0072469J",
    )
    row = _open(_book(expenses=[expense]))["RECIBIDAS_GASTOS"][3]
    cells = {c.column_letter: c.value for c in row if c.value is not None}
    assert cells == {
        "A": 2026,
        "B": "1T",
        "C": "A",
        "D": "05",
        "E": "763",
        "F": "F1",
        "G": "G19",
        "H": 139.67,
        "I": datetime(2026, 3, 2),
        "K": "UA30427026",
        "M": datetime(2026, 3, 2),
        "N": "1",
        "R": "N0072469J",
        "S": "Apple",
        "T": "01",
        "U": "N",
        "V": "N",
        "W": "N",
        "Z": 169,
        "AA": 139.67,
        "AB": 21,
        "AC": 29.33,
        "AD": 29.33,
    }


def test_amortization_rows_follow_the_invoice_rows_on_the_expense_sheet():
    asset = make_asset(acquisition_date=date(2026, 1, 10), annual_amortization_amount=D("400.00"))
    book = _book(expenses=[make_expense()], assets=[asset], quarter=1)
    sheet = _open(book)["RECIBIDAS_GASTOS"]
    assert sheet.max_row == 4
    assert [sheet[f"F{r}"].value for r in (3, 4)] == ["F1", "SF"]
    assert (sheet["G4"].value, sheet["N4"].value, sheet["R4"].value, sheet["S4"].value) == ("GY8", "1", None, None)
    assert sheet["I4"].value == datetime(2026, 3, 31)


def test_a_gasto_with_no_deductible_expense_leaves_concept_and_amount_empty():
    sheet = _open(_book(expenses=[make_expense(deductible_percentage=D("0.00"))]))["RECIBIDAS_GASTOS"]
    assert sheet["G3"].value is None and sheet["H3"].value is None


def test_a_reverse_charge_us_gasto_carries_the_foreign_identification():
    expense = make_expense(
        operation_type=OperationType.REVERSE_CHARGE,
        provider_country="US",
        provider_tax_id="PMB 90375",
        base_amount=D("17.16"),
    )
    sheet = _open(_book(expenses=[expense]))["RECIBIDAS_GASTOS"]
    assert (sheet["P3"].value, sheet["Q3"].value, sheet["R3"].value) == ("06", "US", "PMB 90375")
    assert (sheet["T3"].value, sheet["V3"].value) == ("01", "S")


# --- file name and size ---


def test_the_file_is_named_from_year_nif_type_and_the_letters_and_digits_of_the_name():
    entity = make_entity(name="Acme S.L.", nif="B12345678")
    assert file_name(entity, 2026) == "2026B12345678TAcmeSL.xlsx"


def test_the_name_keeps_accented_and_cyrillic_letters_and_drops_everything_else():
    entity = make_entity(name="José  Peña-Ковальчук, 2º", nif="12.345.678-Z")
    assert file_name(entity, 2026) == "202612345678ZTJoséPeñaКовальчук2º.xlsx"


def test_an_empty_name_leaves_just_the_prefix():
    assert file_name(make_entity(name="  ... "), 2026) == "2026B12345678T.xlsx"


def test_a_workbook_of_the_samples_size_is_far_under_the_limit():
    incomes = [make_income(invoice_number=f"26{n:04d}") for n in range(1, 10)]
    expenses = [make_expense(invoice_number=f"INV{n}") for n in range(1, 48)]
    content = build_workbook(_book(incomes=incomes, expenses=expenses))
    assert len(content) < MAX_FILE_BYTES // 100


def test_a_workbook_over_four_megabytes_is_refused(monkeypatch):
    monkeypatch.setattr(workbook_module, "MAX_FILE_BYTES", 1000)
    with pytest.raises(FileTooLarge):
        build_workbook(_book(incomes=[make_income()]))
