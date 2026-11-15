from decimal import Decimal

import pytest

from app.core.categories import ExpenseCategory
from app.core.invoice_types import InvoiceType
from app.core.operations import OperationType
from app.schemas.libro_registro import LibroReviewReason as Reason
from app.services.libro_registro import (
    Activity,
    Identification,
    _derive_expense,
    _derive_income,
    identify_party,
)
from tests.libro_factories import make_expense, make_income

ACTIVITY = Activity(codigo="A", tipo="05", epigrafe="763")


def _income_row(**overrides):
    row, reasons = _derive_income(make_income(**overrides), ACTIVITY)
    assert reasons == [] and row is not None, reasons
    return row


def _expense_row(is_investment=False, **overrides):
    row, reasons = _derive_expense(make_expense(**overrides), ACTIVITY, 1, is_investment)
    assert reasons == [] and row is not None, reasons
    return row


# --- identification (task 2.1) ---


def test_spanish_party_goes_by_its_cleaned_nif_with_no_type():
    assert identify_party("ES", "B-72684988") == (Identification(tipo=None, pais=None, id="B72684988"), [])
    assert identify_party("ES", " 1234.5678 z") == (Identification(tipo=None, pais=None, id="12345678Z"), [])


def test_eu_party_is_type_02_with_its_vat_number_and_no_country():
    assert identify_party("IE", "IE9740425P") == (Identification(tipo="02", pais=None, id="IE9740425P"), [])
    assert identify_party("EE", "ee 102.283-929") == (Identification(tipo="02", pais=None, id="EE102283929"), [])


def test_greece_is_identified_by_its_el_prefix():
    assert identify_party("GR", "EL123456789") == (Identification(tipo="02", pais=None, id="EL123456789"), [])


def test_party_outside_the_eu_is_type_06_with_country_and_the_id_as_typed():
    assert identify_party("US", "PMB 90375") == (Identification(tipo="06", pais="US", id="PMB 90375"), [])
    assert identify_party("GB", "GB123456789") == (Identification(tipo="06", pais="GB", id="GB123456789"), [])


def test_missing_country_is_a_reason_and_nothing_is_inferred_from_the_id():
    assert identify_party(None, "IE9740425P") == (None, [Reason.MISSING_COUNTRY])


def test_missing_tax_id_is_a_reason():
    assert identify_party("ES", None) == (None, [Reason.MISSING_TAX_ID])
    assert identify_party("US", "   ") == (None, [Reason.MISSING_TAX_ID])


def test_missing_tax_id_and_country_are_both_reported():
    assert identify_party(None, None) == (None, [Reason.MISSING_TAX_ID, Reason.MISSING_COUNTRY])


@pytest.mark.parametrize("tax_id", ["B7268498", "B726849888", "B7268-498!", "ESB72684988"])
def test_malformed_spanish_nif_is_invalid(tax_id):
    assert identify_party("ES", tax_id) == (None, [Reason.INVALID_TAX_ID])


def test_eu_id_without_its_prefix_is_a_mismatch():
    assert identify_party("IE", "9740425P") == (None, [Reason.VAT_PREFIX_MISMATCH])
    assert identify_party("IE", "DE123456789") == (None, [Reason.VAT_PREFIX_MISMATCH])


def test_an_id_of_more_than_twenty_characters_is_never_truncated():
    assert identify_party("US", "X" * 21) == (None, [Reason.TAX_ID_TOO_LONG])
    assert identify_party("IE", "IE" + "1" * 19) == (None, [Reason.TAX_ID_TOO_LONG])
    identification, reasons = identify_party("US", "X" * 20)
    assert reasons == [] and identification is not None and len(identification.id) == 20


# --- income qualification (task 2.2) ---


def test_eu_business_client_is_n2_type_02_with_base_equal_to_total():
    row = _income_row(client_country="EE", client_tax_id="EE102283929", base_amount=Decimal("4800.00"))
    assert row.calificacion == "N2"
    assert row.identificacion == Identification(tipo="02", pais=None, id="EE102283929")
    assert row.base_imponible == row.total_factura == Decimal("4800.00")
    assert row.tipo_iva == Decimal("0.00") and row.cuota_iva == Decimal("0.00")


def test_client_outside_the_eu_is_n2_with_a_foreign_type_and_country():
    row = _income_row(client_country="GB", client_tax_id="GB123456789")
    assert row.calificacion == "N2"
    assert row.identificacion == Identification(tipo="06", pais="GB", id="GB123456789")


def test_exempt_income_is_a_review_reason_not_a_row():
    row, reasons = _derive_income(make_income(operation_type=OperationType.EXEMPT), ACTIVITY)
    assert row is None
    assert reasons == [Reason.EXEMPT_CAUSE_UNKNOWN]


def test_reverse_charge_income_is_s2_with_type_and_cuota_zero():
    row = _income_row(
        operation_type=OperationType.REVERSE_CHARGE, client_country="ES", client_tax_id="B72684988", iva_rate=Decimal("21")
    )
    assert row.calificacion == "S2"
    assert row.tipo_iva == Decimal("0.00") and row.cuota_iva == Decimal("0.00")
    assert row.total_factura == row.base_imponible


def test_taxable_income_is_s1_with_its_rate_even_at_zero():
    row = _income_row(
        operation_type=OperationType.TAXABLE,
        client_country="ES",
        client_tax_id="B72684988",
        base_amount=Decimal("1000.00"),
        iva_rate=Decimal("0.00"),
    )
    assert row.calificacion == "S1"
    assert row.tipo_iva == Decimal("0.00") and row.cuota_iva == Decimal("0.00")


# --- gasto classification (task 2.2) ---


def test_taxable_gasto_is_clave_01_with_both_flags_n():
    row = _expense_row()
    assert (row.clave, row.bien_inversion, row.inversion_sujeto_pasivo) == ("01", "N", "N")
    assert row.tipo_iva == Decimal("21.00")


def test_reverse_charge_from_an_eu_provider_is_clave_09_with_type_02():
    row = _expense_row(
        operation_type=OperationType.REVERSE_CHARGE,
        provider_country="IE",
        provider_tax_id="IE9740425P",
        base_amount=Decimal("300.00"),
    )
    assert (row.clave, row.inversion_sujeto_pasivo) == ("09", "N")
    assert row.identificacion == Identification(tipo="02", pais=None, id="IE9740425P")
    assert row.total_factura == row.base_imponible == Decimal("300.00")
    assert row.tipo_iva == row.cuota_soportada == row.cuota_deducible == Decimal("0.00")


def test_reverse_charge_from_outside_the_eu_is_clave_01_with_the_flag_s():
    row = _expense_row(
        operation_type=OperationType.REVERSE_CHARGE,
        provider_country="US",
        provider_tax_id="PMB 90375",
        base_amount=Decimal("17.16"),
    )
    assert (row.clave, row.inversion_sujeto_pasivo) == ("01", "S")
    assert row.identificacion == Identification(tipo="06", pais="US", id="PMB 90375")
    assert row.total_factura == row.base_imponible == Decimal("17.16")


def test_reverse_charge_from_a_spanish_provider_is_clave_01_with_the_flag_s():
    row = _expense_row(operation_type=OperationType.REVERSE_CHARGE)
    assert (row.clave, row.inversion_sujeto_pasivo) == ("01", "S")


def test_eu_provider_without_a_matching_vat_number_is_unplaceable():
    row, reasons = _derive_expense(
        make_expense(provider_country="IE", provider_tax_id="B72684988"), ACTIVITY, 1, False
    )
    assert row is None
    assert reasons == [Reason.VAT_PREFIX_MISMATCH]


@pytest.mark.parametrize("operation_type", [OperationType.EXEMPT, OperationType.NON_SUBJECT])
def test_exempt_and_non_subject_gastos_have_no_iva_and_total_equal_to_base(operation_type):
    row = _expense_row(operation_type=operation_type)
    assert row.tipo_iva == row.cuota_soportada == row.cuota_deducible == Decimal("0.00")
    assert row.total_factura == row.base_imponible == Decimal("80.00")
    assert row.clave == "01" and row.inversion_sujeto_pasivo == "N"


def test_partly_deductible_gasto_deducts_half_the_base_and_half_the_cuota():
    row = _expense_row(base_amount=Decimal("100.00"), deductible_percentage=Decimal("50.00"))
    assert row.gasto_deducible == Decimal("50.00")
    assert row.cuota_soportada == Decimal("21.00")
    assert row.cuota_deducible == Decimal("10.50")
    assert row.total_factura == Decimal("121.00")
    assert row.concepto == "G19"


def test_gasto_at_zero_percent_has_no_concept_and_no_deductible_expense():
    row = _expense_row(deductible_percentage=Decimal("0.00"))
    assert row.concepto is None and row.gasto_deducible is None
    assert row.cuota_deducible == Decimal("0.00")


def test_gasto_in_an_amortization_account_uses_the_same_table():
    assert _expense_row(category=ExpenseCategory.A681).concepto == "GY8"
    assert _expense_row(category=ExpenseCategory.A680).concepto == "G38"


def test_a_gasto_without_an_invoice_number_is_not_flagged():
    row = _expense_row(invoice_number=None)
    assert row.numero_factura is None
    assert _expense_row(invoice_number="  ").numero_factura is None


def test_simplified_gasto_without_iva_is_placed():
    row = _expense_row(invoice_type=InvoiceType.F2, operation_type=OperationType.EXEMPT)
    assert row.tipo_factura == "F2"
