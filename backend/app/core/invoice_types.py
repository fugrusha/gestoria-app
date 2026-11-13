from enum import StrEnum


class InvoiceType(StrEnum):
    """Kind of invoice a gasto was issued as, using AEAT's codes for the libro registro.

    F1 is a full invoice, F2 a simplified one. Rectifying invoices (R1-R5) are not modelled: they would need a
    reference to the invoice they correct.
    """

    F1 = "F1"
    F2 = "F2"
