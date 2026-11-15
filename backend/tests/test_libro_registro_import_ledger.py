"""Importing ContaSimple's sample into a ledger: rows already present, contact links and the reconciliation."""

import uuid
from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.core.operations import OperationType
from app.models.contact import Contact
from app.models.entity import LegalEntity
from app.models.expense import Expense
from app.models.income import Income
from app.services.libro_registro_import_ledger import run_import
from tests.conftest import TestingSessionLocal
from tests.libro_import_helpers import (
    EXPENSES,
    INCOMES,
    altered,
    sample_bytes,
    truncated,
    with_copied_expense,
)

D = Decimal


@pytest.fixture
def db():
    session = TestingSessionLocal()
    yield session
    session.close()


def _entity(db, nif="Z3258831N") -> LegalEntity:
    entity = LegalEntity(id=uuid.uuid4(), owner_id=uuid.uuid4(), name="Mi actividad", nif=nif)
    db.add(entity)
    db.commit()
    return entity


def _rows(db, entity) -> tuple[int, int]:
    return (
        db.scalar(select(func.count()).select_from(Income).where(Income.entity_id == entity.id)),
        db.scalar(select(func.count()).select_from(Expense).where(Expense.entity_id == entity.id)),
    )


def _import(db, entity, content, dry_run=False, name=None):
    return run_import(db, entity, content, name, dry_run)


# --- rows already present (task 3.1) ---


def test_a_dry_run_counts_everything_as_new_and_saves_nothing(db):
    entity = _entity(db)
    report = _import(db, entity, sample_bytes(), dry_run=True)
    assert (report.counts.ingresos.read, report.counts.ingresos.new) == (9, 9)
    assert (report.counts.gastos.read, report.counts.gastos.new) == (47, 47)
    assert (report.saved, report.dry_run) == (False, True)
    assert _rows(db, entity) == (0, 0)


def test_a_real_run_saves_the_new_rows(db):
    entity = _entity(db)
    report = _import(db, entity, sample_bytes())
    assert report.saved is True
    assert _rows(db, entity) == (9, 47)
    assert (report.counts.ingresos.already_present, report.counts.gastos.already_present) == (0, 0)


def test_the_same_file_again_adds_nothing(db):
    entity = _entity(db)
    _import(db, entity, sample_bytes())
    report = _import(db, entity, sample_bytes())
    assert (report.counts.ingresos.new, report.counts.ingresos.already_present) == (0, 9)
    assert (report.counts.gastos.new, report.counts.gastos.already_present) == (0, 47)
    assert _rows(db, entity) == (9, 47)


def test_a_longer_file_adds_only_what_is_new(db):
    entity = _entity(db)
    _import(db, entity, truncated(incomes=6, expenses=30))
    assert _rows(db, entity) == (6, 30)
    report = _import(db, entity, sample_bytes())
    assert (report.counts.ingresos.already_present, report.counts.ingresos.new) == (6, 3)
    assert (report.counts.gastos.already_present, report.counts.gastos.new) == (30, 17)
    assert _rows(db, entity) == (9, 47)


def test_two_identical_gastos_in_the_file_against_one_in_the_ledger(db):
    entity = _entity(db)
    _import(db, entity, sample_bytes())
    report = _import(db, entity, with_copied_expense(source_row=5))  # a second copy of one gasto
    assert (report.counts.gastos.new, report.counts.gastos.already_present) == (1, 47)
    assert _rows(db, entity) == (9, 48)


def test_two_identical_gastos_into_an_empty_ledger_stay_two(db):
    entity = _entity(db)
    report = _import(db, entity, with_copied_expense(source_row=5))
    assert report.counts.gastos.new == 48
    assert _rows(db, entity) == (9, 48)


def test_a_ledger_with_more_copies_than_the_file_loses_none(db):
    entity = _entity(db)
    _import(db, entity, with_copied_expense(source_row=5))  # two copies in the ledger
    report = _import(db, entity, sample_bytes())  # one in the file
    assert report.counts.gastos.new == 0 and report.counts.gastos.already_present == 47
    assert _rows(db, entity) == (9, 48)


def test_an_income_with_the_same_number_and_another_base_is_different_and_left_alone(db):
    entity = _entity(db)
    _import(db, entity, sample_bytes())
    report = _import(db, entity, altered({(INCOMES, 3, "base_imponible"): 4801, (INCOMES, 3, "ingreso_computable"): 4801}))
    assert report.counts.ingresos.different == 1 and report.counts.ingresos.already_present == 8
    assert [(d.row, d.number, d.fields) for d in report.different] == [(3, "269001", ["base"])]
    assert db.scalar(select(Income.base_amount).where(Income.invoice_number == "269001")) == D("4800.00")
    assert _rows(db, entity) == (9, 47)


def test_a_different_client_or_date_is_named(db):
    entity = _entity(db)
    _import(db, entity, sample_bytes())
    content = altered({(INCOMES, 3, "nombre"): "Otro", (INCOMES, 3, "fecha_expedicion"): "30/01/2026"})
    report = _import(db, entity, content)
    assert report.different[0].fields == ["client", "date"]


def test_another_entitys_rows_are_not_a_match(db):
    first, second = _entity(db), _entity(db)
    _import(db, first, sample_bytes())
    report = _import(db, second, sample_bytes())
    assert report.counts.ingresos.new == 9 and report.counts.gastos.new == 47
    assert _rows(db, first) == (9, 47) and _rows(db, second) == (9, 47)


# --- contacts (task 3.2) ---


def _contact(db, entity, tax_id, name="Contacto") -> Contact:
    contact = Contact(entity_id=entity.id, name=name, tax_id=tax_id)
    db.add(contact)
    db.commit()
    return contact


def test_a_row_points_at_the_one_contact_with_its_tax_id(db):
    entity = _entity(db)
    client = _contact(db, entity, "ee-100000001")  # the same id once normalised
    _import(db, entity, sample_bytes())
    incomes = list(db.scalars(select(Income).where(Income.entity_id == entity.id)))
    assert {i.contact_id for i in incomes} == {client.id}
    assert all(i.client_name == "Nordlicht OÜ" for i in incomes)  # the row keeps its own copy
    gastos = list(db.scalars(select(Expense).where(Expense.entity_id == entity.id)))
    assert {e.contact_id for e in gastos} == {None}


def test_a_gasto_points_at_a_provider_contact(db):
    entity = _entity(db)
    provider = _contact(db, entity, "B00000022")
    _import(db, entity, sample_bytes())
    linked = list(db.scalars(select(Expense).where(Expense.contact_id == provider.id)))
    assert len(linked) == 7  # the seven 140.50 invoices


def test_two_contacts_with_one_tax_id_link_nothing(db):
    entity = _entity(db)
    _contact(db, entity, "EE100000001", "Uno")
    _contact(db, entity, "EE100000001", "Dos")
    _import(db, entity, sample_bytes())
    assert db.scalar(select(func.count()).select_from(Income).where(Income.contact_id.is_not(None))) == 0


def test_no_contact_is_created_or_changed(db):
    entity = _entity(db)
    contact = _contact(db, entity, "EE100000001", "Uno")
    _import(db, entity, sample_bytes())
    assert db.scalar(select(func.count()).select_from(Contact)) == 1
    db.refresh(contact)
    assert (contact.name, contact.tax_id) == ("Uno", "EE100000001")


# --- the reconciliation (task 3.3) ---


def _figures(report):
    return {
        (q.year, q.quarter, f.key.value, f.rate): f for q in report.reconciliation for f in q.figures
    }


def test_the_sample_reconciles_except_the_seven_cuotas_and_the_four_deductibles(db):
    entity = _entity(db)
    report = _import(db, entity, sample_bytes(), dry_run=True)
    assert [(q.year, q.quarter) for q in report.reconciliation] == [(2026, 1), (2026, 2), (2026, 3)]

    differing = {key: f for key, f in _figures(report).items() if f.difference != 0}
    # IVA: only the soportado cuota at 21 %, one cent per 140.50 invoice: 3 in 1T, 2 in 2T, 2 in 3T.
    cuotas = {k[:2]: f for k, f in differing.items() if k[2] == "soportado_cuota"}
    assert {k: f.difference for k, f in cuotas.items()} == {(2026, 1): D("0.03"), (2026, 2): D("0.02"), (2026, 3): D("0.02")}
    assert all(k[3] == D("21.00") for k in differing if k[2] == "soportado_cuota")
    assert sum(len(f.rows) for f in cuotas.values()) == 7
    assert {r.cause.value for f in cuotas.values() for r in f.rows} == {"cuota_differs"}
    assert {k[2] for k in differing} == {"soportado_cuota", "gastos_deducibles"}

    # Modelo 130: the incomes agree, the gastos differ by the four deductible amounts, all in 3T.
    assert {k[:2] for k in differing if k[2] == "gastos_deducibles"} == {(2026, 3)}
    gastos = differing[(2026, 3, "gastos_deducibles", None)]
    assert gastos.difference == D("-2.15")  # +0.01 -0.72 -0.74 -0.70
    assert sorted(r.row for r in gastos.rows) == [38, 39, 43, 44]
    assert {r.cause.value for r in gastos.rows} == {"deductible_rounded"}


def test_a_matching_figure_has_no_difference_and_no_rows(db):
    entity = _entity(db)
    report = _import(db, entity, sample_bytes(), dry_run=True)
    ingresos = _figures(report)[(2026, 1, "ingresos_computables", None)]
    assert (ingresos.file, ingresos.app, ingresos.difference, ingresos.rows) == (D("15800.00"), D("15800.00"), D("0.00"), [])
    assert [q.matches for q in report.reconciliation] == [False, False, False]


def test_the_ledger_after_saving_is_what_is_compared_not_only_the_file(db):
    # An existing income that is not in the file shows up in the app's figure and not in the file's.
    entity = _entity(db)
    db.add(
        Income(
            entity_id=entity.id,
            invoice_number="X1",
            issue_date=date(2026, 2, 1),
            client_name="Otro",
            base_amount=D("100.00"),
            operation_type=OperationType.NON_SUBJECT,
        )
    )
    db.commit()
    report = _import(db, entity, sample_bytes(), dry_run=True)
    ingresos = _figures(report)[(2026, 1, "ingresos_computables", None)]
    assert ingresos.difference == D("100.00")


def test_a_skipped_but_different_income_is_listed_against_the_figure(db):
    entity = _entity(db)
    _import(db, entity, sample_bytes())
    changed = altered({(INCOMES, 3, "base_imponible"): 4801, (INCOMES, 3, "ingreso_computable"): 4801})
    report = _import(db, entity, changed, dry_run=True)
    ingresos = _figures(report)[(2026, 1, "ingresos_computables", None)]
    assert ingresos.difference == D("-1.00")
    assert [(r.row, r.cause.value) for r in ingresos.rows] == [(3, "different")]


def test_a_period_that_disagrees_with_the_date_is_listed(db):
    entity = _entity(db)
    report = _import(db, entity, altered({(INCOMES, 3, "periodo"): "2T"}), dry_run=True)
    q1 = _figures(report)[(2026, 1, "ingresos_computables", None)]
    assert q1.difference != 0
    assert [(r.row, r.cause.value) for r in q1.rows] == [(3, "period_differs")]


def test_a_dry_run_leaves_the_ledger_unchanged_even_after_the_reports_ran(db):
    entity = _entity(db)
    _import(db, entity, truncated(incomes=2, expenses=2))
    before = _rows(db, entity)
    _import(db, entity, sample_bytes(), dry_run=True)
    assert _rows(db, entity) == before


def test_a_file_with_an_error_saves_nothing_and_has_no_reconciliation(db):
    entity = _entity(db)
    report = _import(db, entity, altered({(EXPENSES, 5, "fecha_expedicion"): "31/02/2026"}))
    assert (report.saved, len(report.errors), report.reconciliation) == (False, 1, [])
    assert _rows(db, entity) == (0, 0)


def test_a_failure_while_saving_leaves_no_row(db, monkeypatch):
    entity = _entity(db)

    def boom(*args, **kwargs):
        raise RuntimeError("the database went away")

    monkeypatch.setattr("app.services.libro_registro_import_ledger.compute_modelo_130", boom)
    with pytest.raises(RuntimeError):
        _import(db, entity, sample_bytes())
    assert _rows(db, entity) == (0, 0)


def test_the_files_name_with_another_nif_is_a_warning_and_does_not_block(db):
    entity = _entity(db, nif="12345678Z")
    report = _import(db, entity, sample_bytes(), name="2026Z3258831NTName.xlsx")
    assert report.saved is True
    assert report.warnings[0].reason.value == "entity_nif_differs"
    assert (report.warnings[0].sheet, report.warnings[0].row) == (None, None)
