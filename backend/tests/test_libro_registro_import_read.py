"""Reading ContaSimple's libro registro workbook into typed rows and the errors found row by row."""

import io
from decimal import Decimal

import openpyxl
import pytest

from app.core.libro_registro import MAX_FILE_BYTES
from app.schemas.libro_registro_import import ImportErrorReason as Reason
from app.services.libro_registro import build_libro_registro
from app.services.libro_registro_import import FileTooLarge, NotALibroWorkbook, party_country, read_libro_registro
from app.services.libro_registro_workbook import build_workbook
from tests.libro_factories import make_asset, make_entity, make_expense, make_income
from tests.libro_import_helpers import (
    EXPENSES,
    INCOMES,
    altered,
    header_only,
    sample_bytes,
)


def _errors(content: bytes) -> list[tuple[str, int, str]]:
    return [(issue.sheet, issue.row, issue.reason.value) for issue in read_libro_registro(content).errors]


# --- the workbook (task 1.2) ---


def test_the_sample_has_9_incomes_and_47_gastos():
    book = read_libro_registro(sample_bytes())
    assert (len(book.incomes), len(book.expenses)) == (9, 47)


def test_the_unaltered_sample_has_no_error():
    assert read_libro_registro(sample_bytes()).errors == []


def test_rows_carry_their_sheet_and_row_number():
    book = read_libro_registro(sample_bytes())
    assert (book.incomes[0].sheet, book.incomes[0].row) == ("ingresos", 3)
    assert (book.expenses[-1].sheet, book.expenses[-1].row) == ("gastos", 49)


def test_money_is_exact_to_the_cent_whatever_the_float():
    book = read_libro_registro(sample_bytes())
    assert book.incomes[-1]["base_imponible"] == Decimal("10375.80")
    assert all(isinstance(r["base_imponible"], Decimal) for r in book.incomes + book.expenses)
    noisy = altered({(INCOMES, 3, "base_imponible"): 0.1 + 0.2})
    assert read_libro_registro(noisy).incomes[0]["base_imponible"] == Decimal("0.30")


def test_text_columns_keep_text_and_dates_are_dates():
    row = read_libro_registro(sample_bytes()).incomes[0]
    assert row["numero"] == "269001"
    assert row["fecha_expedicion"].isoformat() == "2026-01-31"
    assert row["serie"] == "Facturas normales"


def test_a_number_typed_into_a_text_column_reads_as_that_number_and_a_code_keeps_its_zero():
    book = read_libro_registro(altered({(INCOMES, 3, "numero"): 260001, (INCOMES, 3, "nif_tipo"): 2}))
    assert book.incomes[0]["numero"] == "260001"
    assert book.incomes[0]["nif_tipo"] == "02"


def test_a_sheet_other_than_the_two_is_ignored():
    # The sample already carries an empty BIENES-INVERSION sheet.
    workbook = openpyxl.load_workbook(io.BytesIO(sample_bytes()))
    assert "BIENES-INVERSION" in workbook.sheetnames
    workbook["BIENES-INVERSION"].append(["not", "read"])
    output = io.BytesIO()
    workbook.save(output)
    assert len(read_libro_registro(output.getvalue()).incomes) == 9


def test_a_file_with_only_headers_has_no_rows():
    book = read_libro_registro(header_only())
    assert (book.incomes, book.expenses, book.errors) == ([], [], [])


def test_a_missing_sheet_is_not_a_libro_workbook():
    with pytest.raises(NotALibroWorkbook, match="RECIBIDAS_GASTOS"):
        read_libro_registro(altered(drop_sheet=EXPENSES))


def test_other_headers_are_not_a_libro_workbook():
    with pytest.raises(NotALibroWorkbook, match="headers"):
        read_libro_registro(altered({(INCOMES, 1, "ejercicio"): "Year"}))


def test_a_csv_renamed_xlsx_is_not_a_libro_workbook():
    with pytest.raises(NotALibroWorkbook, match="readable"):
        read_libro_registro(b"Ejercicio,Periodo\n2026,1T\n")


def test_a_file_over_4_mb_is_refused_before_it_is_read():
    with pytest.raises(FileTooLarge):
        read_libro_registro(b"x" * (MAX_FILE_BYTES + 1))


def test_our_own_export_reads_back():
    # The export writes empty NIF type and country for a Spanish party, which ContaSimple does not.
    entity = make_entity()
    incomes = [make_income(client_country="ES", client_tax_id="B12345678", client_name="Cliente SL")]
    expenses = [make_expense(), make_expense(provider_country="IE", provider_tax_id="IE9740425P")]
    book = build_libro_registro(entity, incomes, expenses, [make_asset()], 2026, 4)
    assert book.ready

    read = read_libro_registro(build_workbook(book))

    assert read.errors == []
    # Two invoices, then one GY8 row for each of the four quarters in which the asset's amortization changes.
    assert (len(read.incomes), len(read.expenses)) == (1, 6)
    assert read.incomes[0]["nif_id"] == "B12345678" and party_country(read.incomes[0]) == "ES"
    assert party_country(read.expenses[1]) == "IE"
    assert {r["concepto"] for r in read.expenses[2:]} == {"GY8"}
    assert {r["tipo_factura"] for r in read.expenses[2:]} == {"SF"}


# --- one error per reason (task 1.3) ---


@pytest.mark.parametrize(
    ("change", "expected"),
    [
        ({(EXPENSES, 5, "fecha_expedicion"): "31/02/2026"}, ("gastos", 5, "date_invalid")),
        ({(EXPENSES, 5, "fecha_expedicion"): None}, ("gastos", 5, "date_invalid")),
        ({(INCOMES, 4, "fecha_expedicion"): "ayer"}, ("ingresos", 4, "date_invalid")),
        ({(EXPENSES, 6, "base_imponible"): "abc"}, ("gastos", 6, "amount_invalid")),
        ({(INCOMES, 4, "base_imponible"): None}, ("ingresos", 4, "amount_invalid")),
        ({(EXPENSES, 7, "cuota_soportada"): "n/a"}, ("gastos", 7, "amount_invalid")),
        ({(EXPENSES, 5, "concepto"): "G99"}, ("gastos", 5, "code_unknown")),
        ({(INCOMES, 3, "concepto"): "I10"}, ("ingresos", 3, "code_unknown")),
        ({(INCOMES, 3, "calificacion"): "S9"}, ("ingresos", 3, "code_unknown")),
        ({(INCOMES, 3, "clave"): "99"}, ("ingresos", 3, "code_unknown")),
        ({(EXPENSES, 3, "nif_tipo"): "99"}, ("gastos", 3, "code_unknown")),
        ({(EXPENSES, 3, "tipo_factura"): "R1"}, ("gastos", 3, "code_unknown")),
        ({(EXPENSES, 3, "periodo"): "5T"}, ("gastos", 3, "code_unknown")),
        ({(INCOMES, 3, "recargo_tipo"): 5.2}, ("ingresos", 3, "unsupported_column")),
        ({(INCOMES, 3, "cobro_importe"): 100}, ("ingresos", 3, "unsupported_column")),
        ({(INCOMES, 3, "clave"): "07"}, ("ingresos", 3, "unsupported_column")),
        ({(EXPENSES, 5, "recargo_cuota"): 1.5}, ("gastos", 5, "unsupported_column")),
        ({(EXPENSES, 5, "pago_importe"): 170}, ("gastos", 5, "unsupported_column")),
        ({(EXPENSES, 5, "importe_retenido"): 10}, ("gastos", 5, "unsupported_column")),
        ({(EXPENSES, 5, "nombre"): "x" * 256}, ("gastos", 5, "field_too_long")),
        ({(EXPENSES, 5, "numero_factura"): "9" * 51}, ("gastos", 5, "field_too_long")),
        ({(INCOMES, 3, "numero"): None}, ("ingresos", 3, "invoice_number_missing")),
        ({(INCOMES, 3, "nif_id"): "LV102283929"}, ("ingresos", 3, "tax_id_country_mismatch")),
        (
            {(EXPENSES, 5, "gasto_deducible"): 70.25},  # half of the base, with the whole cuota deductible
            ("gastos", 5, "deductible_inconsistent"),
        ),
    ],
)
def test_one_altered_cell_gives_exactly_that_error(change, expected):
    assert _errors(altered(change)) == [expected]


def test_the_same_number_twice_flags_both_incomes():
    content = altered({(INCOMES, 4, "numero"): "269001"})
    assert _errors(content) == [("ingresos", 3, "invoice_number_duplicate"), ("ingresos", 4, "invoice_number_duplicate")]


def test_a_gasto_may_repeat_a_number_and_have_none():
    # The sample itself: the two TGSS gastos of 3T have no number, and numbers are not unique for gastos.
    content = altered({(EXPENSES, 4, "numero_factura"): "same", (EXPENSES, 5, "numero_factura"): "same"})
    assert _errors(content) == []


def test_an_error_carries_the_number_and_the_name_to_find_the_row_by():
    issue = read_libro_registro(altered({(INCOMES, 3, "numero"): "269002", (INCOMES, 4, "numero"): "269002"})).errors[0]
    assert (issue.number, issue.name) == ("269002", "Nordlicht OÜ")


def test_two_problems_in_one_row_are_two_errors():
    content = altered({(INCOMES, 3, "fecha_expedicion"): "ayer", (INCOMES, 3, "numero"): None})
    assert sorted(_errors(content)) == [
        ("ingresos", 3, "date_invalid"),
        ("ingresos", 3, "invoice_number_missing"),
    ]


def test_errors_are_ordered_incomes_first_then_by_row():
    content = altered({(EXPENSES, 4, "concepto"): "G99", (INCOMES, 9, "numero"): None, (EXPENSES, 3, "concepto"): "G99"})
    assert [(s, r) for s, r, _ in _errors(content)] == [("ingresos", 9), ("gastos", 3), ("gastos", 4)]


def test_the_sample_rows_that_look_odd_are_not_errors():
    # A US provider whose identification is an address fragment, an Irish company with a Spanish NIF of 11
    # characters, a reverse-charge row with deductible above the base, and a duplicated receipt number.
    assert read_libro_registro(sample_bytes()).errors == []
