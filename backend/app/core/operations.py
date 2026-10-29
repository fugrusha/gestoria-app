from enum import StrEnum


class OperationType(StrEnum):
    """IVA treatment of an income or expense, distinct from its rate so a
    0% taxable operation is not confused with an exempt or non-subject one."""

    TAXABLE = "taxable"
    EXEMPT = "exempt"
    NON_SUBJECT = "non_subject"
    REVERSE_CHARGE = "reverse_charge"


# Operations whose own invoice carries no IVA; reverse charge is self-assessed
# by the buyer, so it is reported separately in Modelo 303.
NO_IVA_OPERATIONS = frozenset({OperationType.EXEMPT, OperationType.NON_SUBJECT, OperationType.REVERSE_CHARGE})
