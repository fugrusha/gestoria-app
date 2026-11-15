"""Mapping the rows of ContaSimple's sample to the values of an `Income` and an `Expense`, with their warnings."""

from decimal import Decimal

from app.core.categories import ExpenseCategory, IncomeCategory
from app.core.invoice_types import InvoiceType
from app.core.operations import OperationType
from app.services.libro_registro_import import (
    entity_nif_warning,
    file_name_nif,
    map_expense,
    map_income,
    read_libro_registro,
)
from tests.libro_import_helpers import EXPENSES, INCOMES, altered, sample_bytes

D = Decimal

_GY8_ROW = {
    (EXPENSES, 3, "tipo_factura"): "SF",
    (EXPENSES, 3, "concepto"): "GY8",
    (EXPENSES, 3, "gasto_deducible"): 100,
    (EXPENSES, 3, "numero_factura"): None,
    (EXPENSES, 3, "nif_tipo"): None,
    (EXPENSES, 3, "nif_pais"): None,
    (EXPENSES, 3, "nif_id"): None,
    (EXPENSES, 3, "nombre"): None,
    (EXPENSES, 3, "base_imponible"): 100,
    (EXPENSES, 3, "total_factura"): 100,
    (EXPENSES, 3, "tipo_iva"): 0,
    (EXPENSES, 3, "cuota_soportada"): 0,
    (EXPENSES, 3, "cuota_deducible"): 0,
}


def _income(row: int, changes=None):
    book = read_libro_registro(altered({(INCOMES, row, a): v for (_, _, a), v in (changes or {}).items()}))
    assert book.errors == []
    mapped, warnings = map_income(next(r for r in book.incomes if r.row == row))
    return mapped, [w.reason.value for w in warnings]


def _expense(row: int, changes=None):
    book = read_libro_registro(altered({(EXPENSES, row, a): v for (_, _, a), v in (changes or {}).items()}))
    assert book.errors == []
    mapped, warnings = map_expense(next(r for r in book.expenses if r.row == row))
    return mapped, [w.reason.value for w in warnings]


# --- incomes (task 2.2) ---


def test_a_non_subject_income_to_an_estonian_business():
    income, warnings = _income(3)
    assert (income.invoice_number, income.issue_date.isoformat()) == ("269001", "2026-01-31")
    assert (income.client_name, income.client_tax_id, income.client_country) == ("Nordlicht OÜ", "EE100000001", "EE")
    assert (income.base_amount, income.iva_rate, income.irpf_withholding_rate) == (D("4800.00"), D("0.00"), D("0.00"))
    assert income.operation_type == OperationType.NON_SUBJECT
    assert income.category == IncomeCategory.A705
    assert income.file_period == (2026, 1) and income.file_ingreso == D("4800.00")
    assert warnings == []


def test_the_serie_is_not_part_of_the_number():
    income, _ = _income(3)
    assert "Facturas" not in income.invoice_number


def test_a_taxable_income_with_a_retention():
    changes = {
        (INCOMES, 3, "calificacion"): "S1",
        (INCOMES, 3, "tipo_iva"): 21,
        (INCOMES, 3, "cuota_iva"): 1008,
        (INCOMES, 3, "tipo_retencion"): 15,
    }
    income, warnings = _income(3, changes)
    assert (income.operation_type, income.iva_rate, income.irpf_withholding_rate) == (
        OperationType.TAXABLE,
        D("21.00"),
        D("15.00"),
    )
    assert income.file_cuota == D("1008.00")
    assert warnings == []


def test_a_reverse_charge_income_has_no_iva():
    income, _ = _income(3, {(INCOMES, 3, "calificacion"): "S2"})
    assert (income.operation_type, income.iva_rate) == (OperationType.REVERSE_CHARGE, D("0.00"))


def test_an_n1_income_is_non_subject_like_n2():
    income, warnings = _income(3, {(INCOMES, 3, "calificacion"): "N1"})
    assert (income.operation_type, income.iva_rate) == (OperationType.NON_SUBJECT, D("0.00"))
    assert warnings == []


def test_an_exempt_income_is_imported_as_exempt_with_a_warning():
    income, warnings = _income(3, {(INCOMES, 3, "calificacion"): None, (INCOMES, 3, "exenta"): "E1"})
    assert income.operation_type == OperationType.EXEMPT
    assert warnings == ["operation_type_assumed"]


def test_a_row_whose_period_disagrees_with_its_date_is_warned_and_keeps_the_files_period():
    income, warnings = _income(3, {(INCOMES, 3, "periodo"): "2T"})
    assert warnings == ["period_differs"]
    assert income.file_period == (2026, 2)


def test_a_monthly_period_maps_to_its_quarter():
    income, warnings = _income(3, {(INCOMES, 3, "periodo"): "01"})
    assert (income.file_period, warnings) == ((2026, 1), [])


def test_a_cuota_that_is_not_base_times_rate_is_warned():
    _, warnings = _income(3, {(INCOMES, 3, "calificacion"): "S1", (INCOMES, 3, "tipo_iva"): 21, (INCOMES, 3, "cuota_iva"): 1007.99})
    assert warnings == ["cuota_differs"]


def test_every_income_of_the_sample_maps_without_a_warning():
    book = read_libro_registro(sample_bytes())
    for row in book.incomes:
        _, warnings = map_income(row)
        assert warnings == []


# --- gastos (task 2.3) ---


def test_the_21_percent_gasto_whose_cuota_is_a_cent_below_the_apps():
    expense, warnings = _expense(5)
    assert (expense.base_amount, expense.iva_rate, expense.operation_type) == (D("140.50"), D("21.00"), OperationType.TAXABLE)
    assert (expense.deductible_percentage, expense.invoice_type) == (D("100"), InvoiceType.F1)
    assert (expense.provider_country, expense.provider_tax_id) == ("ES", "B00000022")
    assert expense.category == ExpenseCategory.A629  # G22, one of seven accounts
    assert sorted(warnings) == ["account_defaulted", "cuota_differs"]
    assert expense.file_cuota_deducible == D("29.50")


def test_a_us_provider_under_the_reverse_charge():
    expense, warnings = _expense(4)
    assert expense.operation_type == OperationType.REVERSE_CHARGE
    assert (expense.provider_country, expense.provider_tax_id) == ("US", "PMB 10001")
    assert (expense.iva_rate, expense.deductible_percentage) == (D("0.00"), D("100"))
    assert expense.category == ExpenseCategory.A6294  # G37 has no source account
    assert sorted(warnings) == ["account_defaulted", "tax_id_not_vat"]


def test_an_irish_acquisition_with_clave_09_and_no_flag_is_a_taxable_zero_percent_gasto_with_a_warning():
    # Only Inversión del Sujeto Pasivo `S` makes a reverse charge; the clave alone does not.
    expense, warnings = _expense(13)
    assert (expense.operation_type, expense.iva_rate) == (OperationType.TAXABLE, D("0.00"))
    assert (expense.provider_country, expense.provider_tax_id) == ("IE", "IE0000001A")
    assert sorted(warnings) == ["account_defaulted", "operation_type_assumed"]


def test_a_simplified_gasto_at_zero_percent_is_non_subject_with_a_warning():
    expense, warnings = _expense(8)
    assert (expense.invoice_type, expense.operation_type) == (InvoiceType.F2, OperationType.NON_SUBJECT)
    assert sorted(warnings) == ["account_defaulted", "operation_type_assumed"]


def test_a_full_invoice_at_zero_percent_is_taxable_with_a_warning():
    expense, warnings = _expense(8, {(EXPENSES, 8, "tipo_factura"): "F1"})
    assert expense.operation_type == OperationType.TAXABLE
    assert "operation_type_assumed" in warnings


def test_a_name_cut_at_40_characters_is_kept_and_warned():
    expense, warnings = _expense(3)
    assert len(expense.provider_name) == 40
    assert warnings == ["name_truncated"]


def test_a_deductible_a_cent_below_the_base_is_rounded_to_100_percent():
    expense, warnings = _expense(38)
    assert expense.deductible_percentage == D("100")
    assert "deductible_rounded" in warnings


def test_a_deductible_above_the_base_is_capped_at_100_percent():
    expense, warnings = _expense(39)
    assert expense.deductible_percentage == D("100")
    assert expense.file_gasto_deducible == D("18.20") and expense.base_amount == D("17.48")
    assert "deductible_rounded" in warnings


def test_a_half_deductible_gasto_is_50_percent_with_no_rounding_warning():
    changes = {(EXPENSES, 5, "gasto_deducible"): 70.25, (EXPENSES, 5, "cuota_deducible"): 14.75}
    expense, warnings = _expense(5, changes)
    assert expense.deductible_percentage == D("50")
    assert "deductible_rounded" not in warnings


def test_a_gasto_with_an_empty_deductible_is_not_deductible():
    changes = {(EXPENSES, 5, "gasto_deducible"): None, (EXPENSES, 5, "cuota_deducible"): None, (EXPENSES, 5, "concepto"): None}
    expense, warnings = _expense(5, changes)
    assert expense.deductible_percentage == D("0")
    assert expense.category == ExpenseCategory.A629
    assert "account_defaulted" in warnings


def test_an_amortization_row_is_a_non_subject_gasto_in_an_amortization_account():
    expense, warnings = _expense(3, _GY8_ROW)
    assert expense.operation_type == OperationType.NON_SUBJECT
    assert expense.category == ExpenseCategory.A681
    assert (expense.provider_name, expense.provider_tax_id, expense.invoice_number) == ("-", None, None)
    assert warnings == ["account_defaulted"]  # GY8 comes from two accounts, 681 and 682


def test_a_gasto_with_a_unique_source_account_has_no_account_warning():
    # G19 is produced only by 623.
    expense, warnings = _expense(7)
    assert expense.category == ExpenseCategory.A623
    assert "account_defaulted" not in warnings


def test_the_gasto_without_a_number_keeps_none():
    expense, _ = _expense(45)
    assert expense.invoice_number is None


# --- the file's name (task 2.4) ---


def test_the_nif_is_read_from_the_file_name():
    assert file_name_nif("2026Z3258831NTHolovkoAndrii copy.xlsx") == "Z3258831N"
    assert file_name_nif("export.xlsx") is None
    assert file_name_nif(None) is None


def test_a_file_name_with_the_entitys_nif_has_no_warning():
    assert entity_nif_warning("2026Z3258831NTName.xlsx", "Z-3258831 N") is None


def test_a_file_name_with_another_nif_is_a_warning_about_the_file():
    issue = entity_nif_warning("2026Z3258831NTName.xlsx", "12345678Z")
    assert issue is not None
    assert (issue.sheet, issue.row, issue.reason.value) == (None, None, "entity_nif_differs")


def test_an_unrecognised_file_name_has_no_warning():
    assert entity_nif_warning("libro.xlsx", "12345678Z") is None
