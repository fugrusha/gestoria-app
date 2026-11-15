"""Code tables of AEAT's libro registro (type `T`, the unified IRPF and IVA book) and the account mapping.

The code lists are copied from AEAT's design workbook (`ai-docs/aeat-design/LSI.xlsx`, validation lists of the
sheets EXPEDIDAS_INGRESOS and RECIBIDAS_GASTOS). The two account tables are our judgement, section 5 of
`ai-docs/libro-registro-research.md`: about a third of the lines have a defensible alternative. A wrong line is one
edit here; a missing line fails `tests/test_libro_registro_codes.py`.
"""

from app.core.categories import ExpenseCategory, IncomeCategory

# --- AEAT's lists ---

INCOME_CONCEPTS = frozenset(f"I{n:02d}" for n in range(1, 10))

# G21 does not exist; GY4 (suministros) and GY8 (amortización del inmovilizado material) are the generic concepts.
EXPENSE_CONCEPTS = frozenset({f"G{n:02d}" for n in range(1, 49) if n != 21} | {"GY4", "GY8"})

# --- Values the export writes ---

INVOICE_TYPE_ACCOUNTING_ENTRY = "SF"  # "asiento sin obligación de emitir factura", own receipt-number sequence
INCOME_INVOICE_TYPE = "F1"
CLAVE_GENERAL = "01"
CLAVE_EU_ACQUISITION = "09"

QUALIFICATION_TAXABLE = "S1"
QUALIFICATION_REVERSE_CHARGE = "S2"
QUALIFICATION_NON_SUBJECT = "N2"

ID_TYPE_EU_VAT = "02"
ID_TYPE_OTHER_DOCUMENT = "06"

DEPRECIATION_CONCEPT = "GY8"

# --- AEAT's field limits ---

INCOME_NUMBER_MAX = 20
EXPENSE_NUMBER_MAX = 40
IDENTIFIER_MAX = 20
NAME_MAX = 40
SIMPLIFIED_INVOICE_LIMIT = 3000  # EUR; a larger F2 is rejected by AEAT
ACTIVITY_CODE_LENGTH = 1
ACTIVITY_TYPE_LENGTH = 2
EPIGRAFE_MAX = 4
MAX_FILE_BYTES = 4 * 1024 * 1024

# --- Account to concept ---

INCOME_CONCEPT_BY_ACCOUNT: dict[IncomeCategory, str] = {
    IncomeCategory.A700: "I01",
    IncomeCategory.A705: "I01",
    IncomeCategory.A7098: "I01",
    IncomeCategory.A7099: "I01",
    IncomeCategory.A740: "I03",
    IncomeCategory.A746: "I04",
    IncomeCategory.A747: "I07",
    IncomeCategory.A752: "I01",
    IncomeCategory.A769: "I02",
}

EXPENSE_CONCEPT_BY_ACCOUNT: dict[ExpenseCategory, str] = {
    ExpenseCategory.A600: "G01",
    ExpenseCategory.A602: "G03",
    ExpenseCategory.A607: "G22",
    ExpenseCategory.A621: "G12",
    ExpenseCategory.A622: "G13",
    ExpenseCategory.A623: "G19",
    ExpenseCategory.A6231: "G42",  # alternative: G19
    ExpenseCategory.A624: "G22",
    ExpenseCategory.A625: "G20",
    ExpenseCategory.A626: "G22",  # alternative: G24
    ExpenseCategory.A627: "G22",
    ExpenseCategory.A628: "GY4",  # or G14 to G17
    ExpenseCategory.A629: "G22",
    ExpenseCategory.A6291: "G17",  # or GY4
    ExpenseCategory.A6292: "G22",
    ExpenseCategory.A6293: "G03",  # alternative: G22
    ExpenseCategory.A6294: "G03",  # alternative: G37
    ExpenseCategory.A6295: "G11",
    ExpenseCategory.A6297: "G22",
    ExpenseCategory.A631: "G26",
    ExpenseCategory.A640: "G04",
    ExpenseCategory.A641: "G07",
    ExpenseCategory.A642: "G05",
    ExpenseCategory.A6421: "G05",
    ExpenseCategory.A6422: "G45",  # the owner's Seguridad Social; G46 if it is a mutualidad
    ExpenseCategory.A649: "G10",
    ExpenseCategory.A660: "G24",
    ExpenseCategory.A662: "G23",
    ExpenseCategory.A663: "G23",
    ExpenseCategory.A680: "G38",
    ExpenseCategory.A681: "GY8",
    ExpenseCategory.A682: "GY8",
}
