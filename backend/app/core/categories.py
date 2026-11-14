from enum import StrEnum


class ExpenseCategory(StrEnum):
    """The gasto accounts of ContaSimple's picklist (PGC group 6), identified by account number. The number is
    the value stored and sent; the Spanish names live in the frontend catalogue. No report reads it except
    through `AMORTIZATION_CATEGORIES`. Mapping an account to AEAT's `G..` concept code belongs to the export."""

    A600 = "600"
    A602 = "602"
    A607 = "607"
    A621 = "621"
    A622 = "622"
    A623 = "623"
    A6231 = "6231"
    A624 = "624"
    A625 = "625"
    A626 = "626"
    A627 = "627"
    A628 = "628"
    A629 = "629"
    A6291 = "6291"
    A6292 = "6292"
    A6293 = "6293"
    A6294 = "6294"
    A6295 = "6295"
    A6297 = "6297"
    A631 = "631"
    A640 = "640"
    A641 = "641"
    A642 = "642"
    A6421 = "6421"
    A6422 = "6422"
    A649 = "649"
    A660 = "660"
    A662 = "662"
    A663 = "663"
    A680 = "680"
    A681 = "681"
    A682 = "682"


class IncomeCategory(StrEnum):
    """The ingreso accounts of ContaSimple's picklist (PGC group 7), identified by account number."""

    A700 = "700"
    A705 = "705"
    A7098 = "7098"
    A7099 = "7099"
    A740 = "740"
    A746 = "746"
    A747 = "747"
    A752 = "752"
    A769 = "769"


# Depreciation is already deducted through the assets (Modelo 130), so a gasto in one of these accounts must
# not also be an asset's invoice and the amortized choice is not offered for it.
AMORTIZATION_CATEGORIES = frozenset({ExpenseCategory.A680, ExpenseCategory.A681, ExpenseCategory.A682})


def stored_values(enum_class: type[StrEnum]) -> list[str]:
    """`values_callable` for a SQLAlchemy Enum column: the table holds the account number, not the member name."""

    return [member.value for member in enum_class]
