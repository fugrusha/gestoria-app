from enum import StrEnum


class InvoiceType(StrEnum):
    """Kind of invoice a gasto was issued as, using AEAT's codes for the libro registro.

    F1 is a full invoice, F2 a simplified one. Rectifying invoices (R1-R5) are not modelled: they would need a
    reference to the invoice they correct.
    """

    F1 = "F1"
    F2 = "F2"


class RectificationCode(StrEnum):
    """AEAT's invoice types of a rectifying invoice (factura rectificativa), by why the original is corrected.
    R5 (rectifying a simplified invoice) is not offered: the app issues only full invoices."""

    R1 = "R1"  # an error founded in law, art. 80 Uno, Dos and Seis LIVA (returns, discounts, a changed price)
    R2 = "R2"  # the client's insolvency proceedings, art. 80 Tres
    R3 = "R3"  # a bad debt, art. 80 Cuatro
    R4 = "R4"  # any other reason
