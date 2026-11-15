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

# --- More of AEAT's lists, for reading a file back (`ai-docs/aeat-design/LSI.xlsx`, validation notes of both sheets) ---

# Clave de Operación. The two sheets list slightly different subsets; the union is accepted for both because a file
# is refused only for a code AEAT does not know at all.
OPERATION_KEYS = frozenset(f"{n:02d}" for n in [*range(1, 16), 17, 18, 19])

# NIF type of a foreign party; empty for a Spanish one. ContaSimple's own file writes `04` with country `ES` for a
# Spanish provider, so `04` is read as given and not treated as a mistake.
IDENTIFICATION_TYPES = frozenset({"02", "03", "04", "05", "06", "07"})

# Calificación de la Operación (a taxable, reverse-charge or non-subject income) and Operación Exenta (the cause).
QUALIFICATIONS = frozenset({QUALIFICATION_TAXABLE, QUALIFICATION_REVERSE_CHARGE, "N1", QUALIFICATION_NON_SUBJECT})
EXEMPTION_CAUSES = frozenset(f"E{n}" for n in range(1, 7))

INVOICE_TYPES_READ = frozenset({"F1", "F2", INVOICE_TYPE_ACCOUNTING_ENTRY})

# Concepts of the depreciation of an asset. A gasto row in one of them is imported as a non-subject gasto in an
# amortization account (680-682) and never as an asset.
AMORTIZATION_CONCEPTS = frozenset({DEPRECIATION_CONCEPT, "G38", *(f"G{n}" for n in range(27, 34))})

# --- Concept to account (the reverse of the two tables above; judgement, section 5 of the research file) ---
#
# One account per concept. Where the forward table has several accounts for a concept (G22 has seven), the one that
# reads best as the plain case is chosen. Where it has none (G37 and most of the personnel and supply
# sub-concepts), the nearest account is chosen; `tests/test_libro_registro_codes.py` pins the list of those, and
# an import reports `account_defaulted` for both kinds. The table decides only the category of an imported row,
# which no report reads apart from 680-682.

INCOME_ACCOUNT_BY_CONCEPT: dict[str, IncomeCategory] = {
    "I01": IncomeCategory.A705,
    "I02": IncomeCategory.A769,
    "I03": IncomeCategory.A740,
    "I04": IncomeCategory.A746,
    "I05": IncomeCategory.A705,  # no account produces it: IVA of a recargo de equivalencia
    "I06": IncomeCategory.A705,  # no account produces it: change in stock
    "I07": IncomeCategory.A747,
    "I08": IncomeCategory.A705,  # no account produces it
    "I09": IncomeCategory.A705,  # no account produces it
}

EXPENSE_ACCOUNT_BY_CONCEPT: dict[str, ExpenseCategory] = {
    "G01": ExpenseCategory.A600,
    "G02": ExpenseCategory.A600,  # no account produces it: change in stock
    "G03": ExpenseCategory.A602,  # also 6293, 6294
    "G04": ExpenseCategory.A640,
    "G05": ExpenseCategory.A642,  # also 6421
    "G06": ExpenseCategory.A6422,  # the old owner's concept, admitted until 1T 2024
    "G07": ExpenseCategory.A641,
    "G08": ExpenseCategory.A6292,
    "G09": ExpenseCategory.A649,
    "G10": ExpenseCategory.A649,
    "G11": ExpenseCategory.A6295,
    "G12": ExpenseCategory.A621,
    "G13": ExpenseCategory.A622,
    "G14": ExpenseCategory.A628,
    "G15": ExpenseCategory.A628,
    "G16": ExpenseCategory.A628,
    "G17": ExpenseCategory.A6291,
    "G18": ExpenseCategory.A628,
    "G19": ExpenseCategory.A623,
    "G20": ExpenseCategory.A625,
    "G22": ExpenseCategory.A629,  # also 607, 624, 626, 627, 6292, 6297
    "G23": ExpenseCategory.A662,  # also 663
    "G24": ExpenseCategory.A660,
    "G25": ExpenseCategory.A631,  # no account produces it: IVA of a recargo de equivalencia
    "G26": ExpenseCategory.A631,
    "G27": ExpenseCategory.A681,
    "G28": ExpenseCategory.A681,
    "G29": ExpenseCategory.A681,
    "G30": ExpenseCategory.A681,
    "G31": ExpenseCategory.A681,
    "G32": ExpenseCategory.A681,
    "G33": ExpenseCategory.A681,
    "G34": ExpenseCategory.A629,
    "G35": ExpenseCategory.A629,
    "G36": ExpenseCategory.A629,
    # The sample's software subscriptions: 6294 (Material informático), also a defensible source of G37 in the export.
    "G37": ExpenseCategory.A6294,
    "G38": ExpenseCategory.A680,
    "G39": ExpenseCategory.A629,
    "G40": ExpenseCategory.A623,
    "G41": ExpenseCategory.A623,
    "G42": ExpenseCategory.A6231,
    "G43": ExpenseCategory.A629,
    "G44": ExpenseCategory.A629,
    "G45": ExpenseCategory.A6422,
    "G46": ExpenseCategory.A6422,
    "G47": ExpenseCategory.A6422,
    "G48": ExpenseCategory.A6422,
    "GY4": ExpenseCategory.A628,
    "GY8": ExpenseCategory.A681,
}


def expense_accounts_for(concept: str) -> int:
    """How many accounts the export turns into `concept`: more than one means the import cannot know which was meant,
    none that the concept has no source account at all."""
    return sum(1 for value in EXPENSE_CONCEPT_BY_ACCOUNT.values() if value == concept)


# Concepts the export would write differently for the account chosen here (the round trip fails).
EXPENSE_CONCEPTS_WITHOUT_ROUND_TRIP = frozenset(
    concept
    for concept, account in EXPENSE_ACCOUNT_BY_CONCEPT.items()
    if EXPENSE_CONCEPT_BY_ACCOUNT[account] != concept
)
