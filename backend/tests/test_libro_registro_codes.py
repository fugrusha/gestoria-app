from app.core.categories import ExpenseCategory, IncomeCategory
from app.core.libro_registro import (
    EXPENSE_CONCEPT_BY_ACCOUNT,
    EXPENSE_CONCEPTS,
    INCOME_CONCEPT_BY_ACCOUNT,
    INCOME_CONCEPTS,
)


def test_every_income_account_has_a_concept():
    assert set(INCOME_CONCEPT_BY_ACCOUNT) == set(IncomeCategory)


def test_every_expense_account_has_a_concept():
    assert set(EXPENSE_CONCEPT_BY_ACCOUNT) == set(ExpenseCategory)


def test_every_income_concept_is_in_aeats_list():
    assert set(INCOME_CONCEPT_BY_ACCOUNT.values()) <= INCOME_CONCEPTS


def test_every_expense_concept_is_in_aeats_list():
    assert set(EXPENSE_CONCEPT_BY_ACCOUNT.values()) <= EXPENSE_CONCEPTS


def test_aeats_lists_match_the_design_workbook():
    assert INCOME_CONCEPTS == {f"I0{n}" for n in range(1, 10)}
    assert "G21" not in EXPENSE_CONCEPTS
    assert {"G01", "G48", "GY4", "GY8"} <= EXPENSE_CONCEPTS
    assert len(EXPENSE_CONCEPTS) == 49


def test_social_security_of_the_owner_is_g45():
    assert EXPENSE_CONCEPT_BY_ACCOUNT[ExpenseCategory.A6422] == "G45"


def test_amortization_account_is_a_depreciation_concept():
    assert EXPENSE_CONCEPT_BY_ACCOUNT[ExpenseCategory.A681] == "GY8"
    assert EXPENSE_CONCEPT_BY_ACCOUNT[ExpenseCategory.A682] == "GY8"
    assert EXPENSE_CONCEPT_BY_ACCOUNT[ExpenseCategory.A680] == "G38"


def test_default_income_account_is_operating_income():
    assert INCOME_CONCEPT_BY_ACCOUNT[IncomeCategory.A705] == "I01"
