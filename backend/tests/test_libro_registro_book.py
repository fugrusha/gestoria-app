import uuid
from datetime import date, datetime
from decimal import Decimal

from app.core.amortization import AmortizationMethod
from app.core.categories import ExpenseCategory, IncomeCategory
from app.core.invoice_types import InvoiceType
from app.core.operations import OperationType
from app.schemas.libro_registro import LibroReviewReason as Reason
from app.services.libro_registro import (
    Activity,
    Identification,
    build_libro_registro,
    load_libro_registro,
    quarter_end,
)
from tests.conftest import TestingSessionLocal
from tests.libro_factories import make_asset, make_entity, make_expense, make_income

D = Decimal


def _book(*, incomes=(), expenses=(), assets=(), entity=None, year=2026, quarter=4):
    return build_libro_registro(entity or make_entity(), list(incomes), list(expenses), list(assets), year, quarter)


def _reasons(book):
    return [(item.kind, item.reason) for item in book.review]


# --- the period (loaded from a database) ---


def _stored(entity, *entries):
    with TestingSessionLocal() as db:
        db.add(entity)
        db.add_all(entries)
        db.commit()
        db.refresh(entity)
        return load_libro_registro(db, entity, 2026, 2)


def test_period_is_the_year_to_date_through_the_quarter_and_nothing_outside_it():
    entity = make_entity()
    inside = [
        make_income(entity_id=entity.id, issue_date=date(2026, 1, 1), invoice_number="260001"),
        make_income(entity_id=entity.id, issue_date=date(2026, 6, 30), invoice_number="260002"),
    ]
    outside = [
        make_income(entity_id=entity.id, issue_date=date(2026, 7, 3), invoice_number="260003"),
        make_income(entity_id=entity.id, issue_date=date(2025, 12, 31), invoice_number="250099"),
    ]
    other_entity = make_income(entity_id=uuid.uuid4(), issue_date=date(2026, 2, 1), invoice_number="260001")
    gastos = [
        make_expense(entity_id=entity.id, expense_date=date(2026, 6, 30)),
        make_expense(entity_id=entity.id, expense_date=date(2025, 12, 31)),
        make_expense(entity_id=entity.id, expense_date=date(2026, 7, 1)),
    ]

    book = _stored(entity, *inside, *outside, other_entity, *gastos)

    assert [row.numero for row in book.income_rows] == ["260001", "260002"]
    assert [row.periodo for row in book.income_rows] == ["1T", "2T"]
    assert [row.fecha_expedicion for row in book.invoice_rows] == [date(2026, 6, 30)]


def test_quarter_end_is_the_last_day_of_the_quarter():
    assert quarter_end(2026, 1) == date(2026, 3, 31)
    assert quarter_end(2026, 2) == date(2026, 6, 30)
    assert quarter_end(2026, 3) == date(2026, 9, 30)
    assert quarter_end(2026, 4) == date(2026, 12, 31)


# --- each entry's quarter ---


def test_income_quarter_follows_its_issue_date():
    row = _book(incomes=[make_income(issue_date=date(2026, 9, 30))]).income_rows[0]
    assert (row.ejercicio, row.periodo) == (2026, "3T")


def test_gasto_dates_and_period_follow_its_date_and_there_is_no_operation_date():
    row = _book(expenses=[make_expense(expense_date=date(2026, 2, 14))]).invoice_rows[0]
    assert (row.fecha_expedicion, row.fecha_recepcion, row.periodo) == (date(2026, 2, 14), date(2026, 2, 14), "1T")
    assert not hasattr(row, "fecha_operacion")


# --- an income row ---


def test_taxable_domestic_income_with_a_withholding():
    income = make_income(
        operation_type=OperationType.TAXABLE,
        client_country="ES",
        client_tax_id="B-72684988",
        client_name="Cliente S.L.",
        base_amount=D("1000.00"),
        iva_rate=D("21.00"),
        irpf_withholding_rate=D("15.00"),
        invoice_number="260010",
    )
    row = _book(incomes=[income]).income_rows[0]
    assert row.ingreso_computable == D("1000.00")
    assert row.base_imponible == D("1000.00")
    assert row.tipo_iva == D("21.00") and row.cuota_iva == D("210.00")
    assert row.total_factura == D("1210.00")  # the withholding is not subtracted
    assert (row.tipo_retencion, row.importe_retenido) == (D("15.00"), D("150.00"))
    assert row.calificacion == "S1"
    assert row.identificacion == Identification(tipo=None, pais=None, id="B72684988")
    assert (row.tipo_factura, row.clave, row.numero, row.nombre) == ("F1", "01", "260010", "Cliente S.L.")
    assert row.actividad == Activity(codigo="A", tipo="05", epigrafe="763")


def test_withholding_columns_are_empty_at_zero():
    row = _book(incomes=[make_income(irpf_withholding_rate=D("0.00"))]).income_rows[0]
    assert row.tipo_retencion is None and row.importe_retenido is None


def test_income_concept_comes_from_its_account():
    assert _book(incomes=[make_income(category=IncomeCategory.A705)]).income_rows[0].concepto == "I01"
    assert _book(incomes=[make_income(category=IncomeCategory.A740)]).income_rows[0].concepto == "I03"


def test_client_name_is_cut_to_forty_characters_and_nothing_else_changes():
    name = "Un nombre de cliente que es demasiado largo para AEAT"
    book = _book(incomes=[make_income(client_name=name)])
    assert book.income_rows[0].nombre == name[:40]
    assert book.ready


def test_the_nine_incomes_of_the_sample_file_are_reproduced():
    sample = [
        ("260001", date(2026, 1, 31), "4800.00", "1T"),
        ("260002", date(2026, 2, 27), "5500.00", "1T"),
        ("260003", date(2026, 3, 31), "5500.00", "1T"),
        ("260004", date(2026, 4, 30), "5700.00", "2T"),
        ("260005", date(2026, 5, 31), "6000.00", "2T"),
        ("260006", date(2026, 6, 30), "5550.00", "2T"),
        ("260007", date(2026, 7, 31), "5550.00", "3T"),
        ("260008", date(2026, 8, 31), "5610.00", "3T"),
        ("260009", date(2026, 9, 17), "10375.80", "3T"),
    ]
    incomes = [
        make_income(invoice_number=number, issue_date=day, base_amount=D(amount)) for number, day, amount, _ in sample
    ]

    book = _book(incomes=reversed(incomes), quarter=3)

    assert book.ready
    got = [
        (r.numero, r.fecha_expedicion, r.ingreso_computable, r.periodo, r.total_factura, r.base_imponible)
        for r in book.income_rows
    ]
    assert got == [(n, d, D(a), p, D(a), D(a)) for n, d, a, p in sample]
    for row in book.income_rows:
        assert (row.ejercicio, row.tipo_factura, row.concepto, row.clave, row.calificacion) == (
            2026,
            "F1",
            "I01",
            "01",
            "N2",
        )
        assert row.identificacion == Identification(tipo="02", pais=None, id="EE102283929")
        assert (row.tipo_iva, row.cuota_iva) == (D("0.00"), D("0.00"))
        assert row.nombre == "Spribe OÜ"
    assert book.ingresos_computables == D("54585.80")


# --- gasto rows and numbering ---


def test_the_sample_anthropic_linkedin_and_apple_rows_are_reproduced():
    anthropic = make_expense(
        category=ExpenseCategory.A6297,
        provider_name="Anthropic, PBC",
        provider_country="US",
        provider_tax_id="PMB 90375",
        invoice_number="ZR1L93LC-0009",
        expense_date=date(2026, 1, 4),
        base_amount=D("17.16"),
        operation_type=OperationType.REVERSE_CHARGE,
    )
    linkedin = make_expense(
        category=ExpenseCategory.A607,
        provider_name="LinkedIn Ireland Unlimited Company",
        provider_country="IE",
        provider_tax_id="IE9740425P",
        invoice_number="781209600187",
        expense_date=date(2026, 2, 24),
        base_amount=D("148.66"),
        operation_type=OperationType.REVERSE_CHARGE,
    )
    apple = make_expense(
        category=ExpenseCategory.A6294,
        provider_name="Apple Distribution International Ltd",
        provider_country="ES",
        provider_tax_id="N0072469J",
        invoice_number="UA30427026",
        expense_date=date(2026, 3, 2),
        base_amount=D("139.67"),
    )

    book = _book(expenses=[apple, anthropic, linkedin], quarter=1)

    assert book.ready
    a, li, p = book.invoice_rows
    assert (a.numero_recepcion, li.numero_recepcion, p.numero_recepcion) == ("1", "2", "3")
    assert (a.clave, a.inversion_sujeto_pasivo, a.identificacion) == ("01", "S", Identification("06", "US", "PMB 90375"))
    assert (a.total_factura, a.base_imponible, a.tipo_iva, a.gasto_deducible) == (D("17.16"),) * 2 + (D("0.00"), D("17.16"))
    assert (li.clave, li.inversion_sujeto_pasivo, li.identificacion) == ("09", "N", Identification("02", None, "IE9740425P"))
    assert (li.total_factura, li.base_imponible) == (D("148.66"), D("148.66"))
    assert (p.clave, p.inversion_sujeto_pasivo, p.identificacion) == ("01", "N", Identification(None, None, "N0072469J"))
    assert (p.total_factura, p.base_imponible, p.tipo_iva, p.cuota_soportada, p.cuota_deducible) == (
        D("169.00"),
        D("139.67"),
        D("21.00"),
        D("29.33"),
        D("29.33"),
    )
    assert (p.concepto, p.gasto_deducible) == ("G03", D("139.67"))
    assert (a.nombre, a.numero_factura) == ("Anthropic, PBC", "ZR1L93LC-0009")


def test_taxable_gasto_row():
    row = _book(expenses=[make_expense(base_amount=D("80.00"))]).invoice_rows[0]
    assert (row.gasto_deducible, row.base_imponible, row.tipo_iva) == (D("80.00"), D("80.00"), D("21.00"))
    assert (row.cuota_soportada, row.cuota_deducible, row.total_factura) == (D("16.80"), D("16.80"), D("96.80"))
    assert (row.clave, row.bien_inversion, row.inversion_sujeto_pasivo, row.deducible_periodo_posterior) == (
        "01",
        "N",
        "N",
        "N",
    )
    assert (row.tipo_factura, row.concepto) == ("F1", "G19")


def test_gastos_are_numbered_by_date_then_creation():
    first = make_expense(expense_date=date(2026, 1, 5), invoice_number="A")
    second = make_expense(expense_date=date(2026, 1, 5), invoice_number="B")  # created later
    third = make_expense(expense_date=date(2026, 2, 2), invoice_number="C")

    book = _book(expenses=[third, second, first])

    assert [(r.numero_factura, r.numero_recepcion) for r in book.invoice_rows] == [("A", "1"), ("B", "2"), ("C", "3")]


def test_a_backdated_gasto_renumbers_the_whole_year_in_date_order():
    existing = [make_expense(expense_date=date(2026, 1, 5)), make_expense(expense_date=date(2026, 2, 2))]
    backdated = make_expense(expense_date=date(2026, 1, 2), invoice_number="NEW")

    book = _book(expenses=[*existing, backdated])

    assert [r.numero_recepcion for r in book.invoice_rows] == ["1", "2", "3"]
    assert book.invoice_rows[0].numero_factura == "NEW"


def test_a_number_does_not_shift_when_an_entry_with_a_reason_is_fixed():
    broken = make_expense(expense_date=date(2026, 1, 2), provider_country=None)
    fine = make_expense(expense_date=date(2026, 1, 3))
    assert _book(expenses=[broken, fine]).invoice_rows[0].numero_recepcion == "2"
    broken.provider_country = "ES"
    assert [r.numero_recepcion for r in _book(expenses=[broken, fine]).invoice_rows] == ["1", "2"]


def test_the_invoice_of_a_linked_asset_is_marked_and_not_deducted():
    expense = make_expense(base_amount=D("1200.00"), invoice_number="MAC-1")
    asset = make_asset(expense_id=expense.id)

    book = _book(expenses=[expense], assets=[asset])

    row = book.invoice_rows[0]
    assert row.bien_inversion == "S"
    assert row.concepto is None and row.gasto_deducible is None
    assert (row.base_imponible, row.cuota_deducible) == (D("1200.00"), D("252.00"))


def test_an_unlinked_gasto_is_not_an_investment_good():
    expense = make_expense()
    other_asset = make_asset(expense_id=uuid.uuid4())
    assert _book(expenses=[expense], assets=[other_asset]).invoice_rows[0].bien_inversion == "N"


# --- amortization rows ---


def test_amortization_goes_out_as_one_row_per_changed_quarter():
    asset = make_asset(
        acquisition_date=date(2026, 2, 15), annual_amortization_amount=D("600.00"), acquisition_cost=D("1200.00")
    )  # monthly: 100.00 through the first quarter, 250.00 through the second

    book = _book(assets=[asset], quarter=2)

    rows = book.amortization_rows
    assert [(r.periodo, r.fecha_expedicion, r.gasto_deducible) for r in rows] == [
        ("1T", date(2026, 3, 31), D("100.00")),
        ("2T", date(2026, 6, 30), D("150.00")),
    ]
    first = rows[0]
    assert (first.tipo_factura, first.concepto, first.fecha_recepcion) == ("SF", "GY8", date(2026, 3, 31))
    assert (first.identificacion, first.nombre, first.numero_factura) == (None, None, None)
    assert (first.tipo_iva, first.cuota_soportada, first.cuota_deducible) == (D("0.00"),) * 3
    assert (first.base_imponible, first.total_factura) == (D("100.00"), D("100.00"))
    assert book.gastos_deducibles == D("250.00")


def test_a_file_through_the_first_quarter_holds_only_its_amortization():
    asset = make_asset(acquisition_date=date(2026, 2, 15), annual_amortization_amount=D("600.00"))
    assert [r.periodo for r in _book(assets=[asset], quarter=1).amortization_rows] == ["1T"]


def test_no_row_for_a_quarter_where_amortization_did_not_change():
    asset = make_asset(
        acquisition_date=date(2026, 4, 10),
        amortization_method=AmortizationMethod.FULL_YEAR,
        annual_amortization_amount=D("300.00"),
    )  # the whole annual amount counts in 2T, nothing more in 3T and 4T

    rows = _book(assets=[asset], quarter=4).amortization_rows

    assert [(r.periodo, r.gasto_deducible) for r in rows] == [("2T", D("300.00"))]


def test_an_asset_acquired_after_the_quarter_has_no_row():
    asset = make_asset(acquisition_date=date(2026, 8, 1))
    assert _book(assets=[asset], quarter=2).amortization_rows == []


def test_amortization_rows_have_their_own_sequence_in_date_order():
    older = make_asset(acquisition_date=date(2026, 1, 10), annual_amortization_amount=D("400.00"))
    newer = make_asset(acquisition_date=date(2026, 4, 10), annual_amortization_amount=D("400.00"))
    invoices = [make_expense(expense_date=date(2026, 1, 5)), make_expense(expense_date=date(2026, 2, 5))]

    book = _book(expenses=invoices, assets=[newer, older], quarter=2)

    assert [(r.periodo, r.numero_recepcion) for r in book.amortization_rows] == [("1T", "1"), ("2T", "2"), ("2T", "3")]
    assert [r.numero_recepcion for r in book.invoice_rows] == ["1", "2"]
    assert [r.tipo_factura for r in book.expense_rows] == ["F1", "F1", "SF", "SF", "SF"]


def test_editing_an_asset_rewrites_the_earlier_quarters():
    asset = make_asset(acquisition_date=date(2026, 2, 15), annual_amortization_amount=D("600.00"))
    assert _book(assets=[asset], quarter=2).amortization_rows[0].gasto_deducible == D("100.00")
    asset.annual_amortization_amount = D("1200.00")
    assert _book(assets=[asset], quarter=2).amortization_rows[0].gasto_deducible == D("200.00")


def test_a_linked_asset_still_amortizes_while_its_invoice_is_marked():
    expense = make_expense(expense_date=date(2026, 2, 15), base_amount=D("1200.00"))
    asset = make_asset(
        expense_id=expense.id, acquisition_date=date(2026, 2, 15), annual_amortization_amount=D("600.00")
    )

    book = _book(expenses=[expense], assets=[asset], quarter=1)

    assert book.invoice_rows[0].bien_inversion == "S"
    assert [r.gasto_deducible for r in book.amortization_rows] == [D("100.00")]
    assert book.gastos_deducibles == D("100.00")


# --- review ---


def test_an_income_number_over_twenty_characters_is_a_reason_and_never_truncated():
    book = _book(incomes=[make_income(invoice_number="N" * 25)])
    assert book.income_rows == []
    assert _reasons(book) == [("income", Reason.NUMBER_TOO_LONG)]
    assert book.review[0].number == "N" * 25


def test_a_gasto_number_over_forty_characters_is_a_reason_but_forty_is_fine():
    assert _reasons(_book(expenses=[make_expense(invoice_number="N" * 41)])) == [("expense", Reason.NUMBER_TOO_LONG)]
    assert _book(expenses=[make_expense(invoice_number="N" * 40)]).invoice_rows[0].numero_factura == "N" * 40


def test_a_simplified_gasto_with_deductible_iva_is_a_reason():
    expense = make_expense(invoice_type=InvoiceType.F2, base_amount=D("20.00"))  # 21 % gives a cuota of 4.20
    book = _book(expenses=[expense])
    assert book.invoice_rows == []
    assert _reasons(book) == [("expense", Reason.SIMPLIFIED_WITH_IVA)]


def test_a_simplified_gasto_over_three_thousand_is_a_reason():
    expense = make_expense(
        invoice_type=InvoiceType.F2, operation_type=OperationType.EXEMPT, base_amount=D("3000.01")
    )
    assert _reasons(_book(expenses=[expense])) == [("expense", Reason.SIMPLIFIED_OVER_LIMIT)]
    at_limit = make_expense(invoice_type=InvoiceType.F2, operation_type=OperationType.EXEMPT, base_amount=D("3000.00"))
    assert _book(expenses=[at_limit]).ready


def test_a_gasto_without_a_tax_id_is_a_reason():
    assert _reasons(_book(expenses=[make_expense(provider_tax_id=None)])) == [("expense", Reason.MISSING_TAX_ID)]


def test_an_income_without_a_client_tax_id_is_a_reason():
    assert _reasons(_book(incomes=[make_income(client_tax_id=None)])) == [("income", Reason.MISSING_TAX_ID)]


def test_an_entry_with_two_problems_appears_once_per_reason():
    expense = make_expense(provider_tax_id=None, provider_country=None, invoice_number="N" * 41)
    book = _book(expenses=[expense])
    assert _reasons(book) == [
        ("expense", Reason.NUMBER_TOO_LONG),
        ("expense", Reason.MISSING_TAX_ID),
        ("expense", Reason.MISSING_COUNTRY),
    ]
    assert {item.id for item in book.review} == {expense.id}


def test_review_items_carry_their_number_name_and_date_and_list_in_date_order():
    late = make_expense(expense_date=date(2026, 3, 1), provider_name="Late", provider_country=None, invoice_number="L1")
    early = make_income(issue_date=date(2026, 1, 9), client_name="Early", client_tax_id=None, invoice_number="E1")

    book = _book(incomes=[early], expenses=[late])

    assert [(i.kind, i.name, i.number, i.date) for i in book.review] == [
        ("income", "Early", "E1", date(2026, 1, 9)),
        ("expense", "Late", "L1", date(2026, 3, 1)),
    ]


def test_an_entry_with_a_reason_yields_no_row_and_the_others_still_do():
    book = _book(incomes=[make_income(client_tax_id=None), make_income()], expenses=[make_expense(provider_country=None)])
    assert len(book.income_rows) == 1 and book.invoice_rows == []
    assert not book.ready


def test_an_entity_without_an_activity_code_is_listed_and_blocks_the_file():
    entity = make_entity(activity_code=None)
    book = _book(entity=entity)
    assert [(i.kind, i.id, i.name, i.date, i.reason) for i in book.review] == [
        ("entity", entity.id, "Acme S.L.", None, Reason.ENTITY_ACTIVITY_MISSING)
    ]


def test_an_entity_activity_of_the_wrong_length_is_listed():
    assert _reasons(_book(entity=make_entity(activity_code="AB"))) == [("entity", Reason.ENTITY_ACTIVITY_MISSING)]
    assert _reasons(_book(entity=make_entity(activity_type="5"))) == [("entity", Reason.ENTITY_ACTIVITY_MISSING)]
    assert _reasons(_book(entity=make_entity(iae_epigrafe=None))) == [("entity", Reason.ENTITY_ACTIVITY_MISSING)]


def test_an_epigrafe_over_four_characters_is_not_a_valid_epigrafe():
    assert _reasons(_book(entity=make_entity(iae_epigrafe="763456"))) == [("entity", Reason.ENTITY_EPIGRAFE_INVALID)]
    assert _book(entity=make_entity(iae_epigrafe="7634")).ready


def test_a_complete_activity_is_on_every_row():
    book = _book(
        entity=make_entity(activity_code="A", activity_type="05", iae_epigrafe="763"),
        incomes=[make_income()],
        expenses=[make_expense()],
        assets=[make_asset()],
    )
    assert book.ready
    for row in [*book.income_rows, *book.expense_rows]:
        assert row.actividad == Activity("A", "05", "763")


def test_entity_items_come_first_and_rows_are_still_derived():
    book = _book(entity=make_entity(activity_code=None), incomes=[make_income(client_tax_id=None), make_income()])
    assert [i.kind for i in book.review] == ["entity", "income"]
    assert len(book.income_rows) == 1


# --- totals and counts ---


def test_totals_and_counts_are_summed_from_the_rows():
    book = _book(
        incomes=[make_income(base_amount=D("1000.00")), make_income(base_amount=D("250.50"))],
        expenses=[
            make_expense(base_amount=D("100.00")),
            make_expense(base_amount=D("100.00"), deductible_percentage=D("50.00")),
            make_expense(base_amount=D("100.00"), deductible_percentage=D("0.00")),
        ],
        assets=[make_asset(acquisition_date=date(2026, 1, 10), annual_amortization_amount=D("400.00"))],
        quarter=1,
    )
    assert book.ingresos_computables == D("1250.50")
    assert book.gastos_deducibles == D("250.00")  # 100 + 50 + 0 + 100 of amortization
    assert (len(book.income_rows), len(book.invoice_rows), len(book.amortization_rows)) == (2, 3, 1)


def test_an_empty_book_is_ready_with_zero_totals():
    book = _book()
    assert book.ready and book.ingresos_computables == D("0.00") and book.gastos_deducibles == D("0.00")


def test_created_at_breaks_ties_between_entries_of_one_day():
    day = date(2026, 1, 5)
    earlier = make_expense(expense_date=day, invoice_number="X", created_at=datetime(2026, 1, 1, 9))
    later = make_expense(expense_date=day, invoice_number="Y", created_at=datetime(2026, 1, 1, 10))
    book = _book(expenses=[later, earlier])
    assert [r.numero_factura for r in book.invoice_rows] == ["X", "Y"]
