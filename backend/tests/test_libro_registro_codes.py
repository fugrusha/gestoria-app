from app.core.categories import AMORTIZATION_CATEGORIES, ExpenseCategory, IncomeCategory
from app.core.libro_registro import (
    AMORTIZATION_CONCEPTS,
    EXPENSE_ACCOUNT_BY_CONCEPT,
    EXPENSE_CONCEPT_BY_ACCOUNT,
    EXPENSE_CONCEPTS,
    EXPENSE_CONCEPTS_WITHOUT_ROUND_TRIP,
    INCOME_ACCOUNT_BY_CONCEPT,
    INCOME_CONCEPT_BY_ACCOUNT,
    INCOME_CONCEPTS,
    expense_accounts_for,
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


# --- the reverse tables the import reads (concept to account) ---


def test_every_expense_concept_has_an_account():
    assert set(EXPENSE_ACCOUNT_BY_CONCEPT) == EXPENSE_CONCEPTS


def test_every_income_concept_has_an_account():
    assert set(INCOME_ACCOUNT_BY_CONCEPT) == INCOME_CONCEPTS


def test_every_chosen_account_is_in_the_forward_table():
    assert set(EXPENSE_ACCOUNT_BY_CONCEPT.values()) <= set(EXPENSE_CONCEPT_BY_ACCOUNT)
    assert set(INCOME_ACCOUNT_BY_CONCEPT.values()) <= set(INCOME_CONCEPT_BY_ACCOUNT)


def test_income_concepts_that_do_not_round_trip_are_the_ones_without_a_source_account():
    broken = {c for c, a in INCOME_ACCOUNT_BY_CONCEPT.items() if INCOME_CONCEPT_BY_ACCOUNT[a] != c}
    assert broken == {"I05", "I06", "I08", "I09"}


def test_expense_concepts_that_cannot_round_trip_are_listed():
    # A concept lands here when no account of the export produces it, so the nearest account was chosen. A change to
    # either table has to change this list on purpose.
    assert EXPENSE_CONCEPTS_WITHOUT_ROUND_TRIP == {
        "G02", "G06", "G08", "G09", "G14", "G15", "G16", "G18", "G25", "G27", "G28", "G29", "G30", "G31",
        "G32", "G33", "G34", "G35", "G36", "G37", "G39", "G40", "G41", "G43", "G44", "G46", "G47", "G48",
    }  # fmt: skip


def test_every_other_expense_concept_round_trips():
    for concept in EXPENSE_CONCEPTS - EXPENSE_CONCEPTS_WITHOUT_ROUND_TRIP:
        assert EXPENSE_CONCEPT_BY_ACCOUNT[EXPENSE_ACCOUNT_BY_CONCEPT[concept]] == concept


def test_a_concept_without_a_round_trip_may_still_have_sources():
    # G03 has three source accounts and round-trips through the one chosen; G44 has none and does not.
    assert expense_accounts_for("G03") == 3 and "G03" not in EXPENSE_CONCEPTS_WITHOUT_ROUND_TRIP
    assert expense_accounts_for("G44") == 0 and "G44" in EXPENSE_CONCEPTS_WITHOUT_ROUND_TRIP


def test_amortization_concepts_import_into_amortization_accounts():
    assert AMORTIZATION_CONCEPTS == {"GY8", "G38", "G27", "G28", "G29", "G30", "G31", "G32", "G33"}
    for concept in AMORTIZATION_CONCEPTS:
        assert EXPENSE_ACCOUNT_BY_CONCEPT[concept] in AMORTIZATION_CATEGORIES


def test_g37_is_the_software_subscription_account():
    assert EXPENSE_ACCOUNT_BY_CONCEPT["G37"] == ExpenseCategory.A6294
    assert expense_accounts_for("G37") == 0


def test_ambiguous_and_unique_concepts_are_told_apart():
    assert expense_accounts_for("G22") == 7
    assert expense_accounts_for("G19") == 1
