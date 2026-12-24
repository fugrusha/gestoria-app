"""Reads a libro registro workbook (AEAT's layout, as ContaSimple exports it) into typed rows and maps them to the
values of the app's own incomes and gastos.

Pure functions, like the export's `build_libro_registro`: bytes in, rows and issues out, no database
(`openspec/changes/add-libro-registro-import/design.md`). Saving, matching against the ledger and the reconciliation
live in `libro_registro_import_ledger.py`.

The layout is the export's column table (`libro_registro_workbook.py`), so a layout fix is one data edit there. The
import is deliberately stricter than the export is wide: a row the app cannot hold faithfully is an *error* that
refuses the whole file, a row it can hold with a stated default is a *warning*.
"""

import io
import re
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any

import openpyxl

from app.core.categories import ExpenseCategory, IncomeCategory
from app.core.eu import EU_VAT_PREFIX, HOME_COUNTRY, normalise_vat, vat_matches_country
from app.core.invoice_types import InvoiceType
from app.core.libro_registro import (
    AMORTIZATION_CONCEPTS,
    EXEMPTION_CAUSES,
    EXPENSE_ACCOUNT_BY_CONCEPT,
    EXPENSE_CONCEPTS,
    IDENTIFICATION_TYPES,
    INCOME_ACCOUNT_BY_CONCEPT,
    INCOME_CONCEPTS,
    INVOICE_TYPES_READ,
    MAX_FILE_BYTES,
    NAME_MAX,
    OPERATION_KEYS,
    QUALIFICATION_NON_SUBJECT,
    QUALIFICATION_REVERSE_CHARGE,
    QUALIFICATION_TAXABLE,
    QUALIFICATIONS,
    expense_accounts_for,
)
from app.core.money import money
from app.core.operations import OperationType
from app.schemas.libro_registro_import import (
    ImportErrorReason,
    ImportSheet,
    ImportWarningReason,
)
from app.services.libro_registro_workbook import (
    EXPENSE_COLUMNS,
    EXPENSE_SHEET,
    INCOME_COLUMNS,
    INCOME_SHEET,
    Column,
)

INCOMES: ImportSheet = "ingresos"
EXPENSES: ImportSheet = "gastos"

FIRST_DATA_ROW = 3  # one-based; rows 1 and 2 are the headers
ZERO = Decimal("0.00")
HUNDRED = Decimal("100")

# Ledger column limits (`app/models/income.py`, `expense.py`): beyond them a value cannot be stored faithfully.
NAME_COLUMN_MAX = 255
TAX_ID_COLUMN_MAX = 32
NUMBER_COLUMN_MAX = 50
COUNTRY_PATTERN = re.compile(r"^[A-Z]{2}$")
QUARTER_PATTERN = re.compile(r"^([1-4])T$")


class FileTooLarge(Exception):
    """The upload is over AEAT's 4 MB limit (413)."""


class NotALibroWorkbook(Exception):
    """The upload is not an `.xlsx` with the two sheets and AEAT's headers (422)."""


# --- layout: the attribute behind each column of the export's table ---

INCOME_ATTRIBUTES = (
    "ejercicio", "periodo", "codigo", "tipo_actividad", "epigrafe", "tipo_factura", "concepto",
    "ingreso_computable", "fecha_expedicion", "fecha_operacion", "serie", "numero", "numero_final",
    "nif_tipo", "nif_pais", "nif_id", "nombre", "clave", "calificacion", "exenta", "total_factura",
    "base_imponible", "tipo_iva", "cuota_iva", "recargo_tipo", "recargo_cuota", "cobro_fecha",
    "cobro_importe", "cobro_medio", "cobro_medio_id", "tipo_retencion", "importe_retenido", "acuerdo",
    "situacion", "ref_catastral", "ref_externa",
)  # fmt: skip

EXPENSE_ATTRIBUTES = (
    "ejercicio", "periodo", "codigo", "tipo_actividad", "epigrafe", "tipo_factura", "concepto",
    "gasto_deducible", "fecha_expedicion", "fecha_operacion", "numero_factura", "numero_final",
    "fecha_recepcion", "numero_recepcion", "numero_recepcion_final", "nif_tipo", "nif_pais", "nif_id",
    "nombre", "clave", "bien_inversion", "inversion_sujeto_pasivo", "deducible_periodo_posterior",
    "deduccion_ejercicio", "deduccion_periodo", "total_factura", "base_imponible", "tipo_iva",
    "cuota_soportada", "cuota_deducible", "recargo_tipo", "recargo_cuota", "pago_fecha", "pago_importe",
    "pago_medio", "pago_medio_id", "tipo_retencion", "importe_retenido", "acuerdo", "situacion",
    "ref_catastral", "ref_externa",
)  # fmt: skip

assert len(INCOME_ATTRIBUTES) == len(INCOME_COLUMNS)
assert len(EXPENSE_ATTRIBUTES) == len(EXPENSE_COLUMNS)

# What each sheet needs converted; every other cell is kept as text and only looked at for "is it empty".
_DATES = {"fecha_expedicion", "fecha_recepcion"}
_REQUIRED_DATES = {"fecha_expedicion"}
_MONEY = {
    "ingreso_computable", "gasto_deducible", "total_factura", "base_imponible", "tipo_iva", "cuota_iva",
    "cuota_soportada", "cuota_deducible", "recargo_tipo", "recargo_cuota", "tipo_retencion", "importe_retenido",
}  # fmt: skip
_REQUIRED_MONEY = {"base_imponible"}
_TWO_DIGIT_CODES = {"nif_tipo", "clave"}


def _norm(text: Any) -> str:
    return " ".join(str(text).split()) if text is not None else ""


# --- one row, as read ---


@dataclass(frozen=True)
class FileRow:
    """One data row of a sheet with its cells converted: `cells` holds `date`, `Decimal` and `str` values, `None` for
    an empty cell. The cells of a conversion that failed are also `None`; the error is in the book's list."""

    sheet: ImportSheet
    row: int
    cells: dict[str, Any]

    def __getitem__(self, attribute: str) -> Any:
        return self.cells.get(attribute)

    @property
    def number(self) -> str | None:
        return self["numero"] if self.sheet == INCOMES else self["numero_factura"]

    @property
    def name(self) -> str | None:
        return self["nombre"]


@dataclass(frozen=True)
class Issue:
    """An error or a warning about one row (`row` is None for a note about the file)."""

    sheet: ImportSheet | None
    row: int | None
    reason: ImportErrorReason | ImportWarningReason
    number: str | None
    name: str | None


@dataclass
class ReadBook:
    incomes: list[FileRow] = field(default_factory=list)
    expenses: list[FileRow] = field(default_factory=list)
    errors: list[Issue] = field(default_factory=list)


# --- cells ---


def _text(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return str(value)
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    text = str(value).strip()
    return text or None


def _to_date(value: Any) -> date | None:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        text = value.strip()
        for pattern in ("%d/%m/%Y", "%Y-%m-%d"):
            try:
                return datetime.strptime(text, pattern).date()
            except ValueError:
                continue
    return None


def _to_money(value: Any) -> Decimal | None:
    """Exact to the cent from the cell's shortest repr, so the sample's float noise never leaks."""
    if isinstance(value, bool) or value is None:
        return None
    try:
        amount = Decimal(str(value).strip())
    except InvalidOperation:
        return None
    return money(amount) if amount.is_finite() else None


def _empty(value: Any) -> bool:
    return value is None or (isinstance(value, str) and not value.strip())


def _convert(sheet: ImportSheet, row_number: int, attributes: tuple[str, ...], raw: tuple, errors: list[Issue]) -> FileRow:
    cells: dict[str, Any] = {}
    reasons: list[ImportErrorReason] = []
    for position, attribute in enumerate(attributes):
        value = raw[position] if position < len(raw) else None
        if attribute in _DATES:
            if _empty(value):
                if attribute in _REQUIRED_DATES:
                    reasons.append(ImportErrorReason.DATE_INVALID)
                cells[attribute] = None
            else:
                converted = _to_date(value)
                if converted is None:
                    reasons.append(ImportErrorReason.DATE_INVALID)
                cells[attribute] = converted
        elif attribute in _MONEY:
            if _empty(value):
                if attribute in _REQUIRED_MONEY:
                    reasons.append(ImportErrorReason.AMOUNT_INVALID)
                cells[attribute] = None
            else:
                converted = _to_money(value)
                if converted is None:
                    reasons.append(ImportErrorReason.AMOUNT_INVALID)
                cells[attribute] = converted
        else:
            text = _text(value)
            if attribute in _TWO_DIGIT_CODES and text is not None and text.isdigit():
                text = text.zfill(2)  # a code typed as the number 2 is the code 02
            cells[attribute] = text
    parsed = FileRow(sheet, row_number, cells)
    for reason in dict.fromkeys(reasons):  # once per kind, in the order met
        errors.append(Issue(sheet, row_number, reason, parsed.number, parsed.name))
    return parsed


# --- the workbook ---


def _header_matches(rows: list[tuple], columns: list[Column]) -> bool:
    top = rows[0] if len(rows) > 0 else ()
    second = rows[1] if len(rows) > 1 else ()

    def cell(row: tuple, position: int) -> str:
        return _norm(row[position]) if position < len(row) else ""

    previous_group: str | None = None
    for position, column in enumerate(columns):
        if column.group is None:
            expected_top, expected_second = column.title, ""
        else:
            expected_top = column.group if column.group != previous_group else ""
            expected_second = column.title
        previous_group = column.group
        if cell(top, position) != _norm(expected_top) or cell(second, position) != _norm(expected_second):
            return False
    return True


def _read_sheet(
    workbook: Any, name: str, sheet: ImportSheet, columns: list[Column], attributes: tuple[str, ...], errors: list[Issue]
) -> list[FileRow]:
    if name not in workbook.sheetnames:
        raise NotALibroWorkbook(f"The sheet {name} is missing")
    rows = list(workbook[name].iter_rows(values_only=True))
    if not _header_matches(rows[:2], columns):
        raise NotALibroWorkbook(f"The headers of the sheet {name} are not AEAT's")
    parsed: list[FileRow] = []
    for offset, raw in enumerate(rows[2:], start=FIRST_DATA_ROW):
        if all(_empty(cell) for cell in raw):
            continue  # a formatted but empty row, as ContaSimple leaves at the foot of a sheet
        parsed.append(_convert(sheet, offset, attributes, raw, errors))
    return parsed


def read_libro_registro(workbook_bytes: bytes) -> ReadBook:
    """The rows of the two sheets with every error found by looking at the row alone (or at the file's incomes
    together, for repeated numbers). Raises `FileTooLarge` or `NotALibroWorkbook`: no row is read in that case."""
    if len(workbook_bytes) > MAX_FILE_BYTES:
        raise FileTooLarge
    try:
        workbook = openpyxl.load_workbook(io.BytesIO(workbook_bytes), read_only=True, data_only=True)
    except Exception as error:  # noqa: BLE001 - openpyxl raises a different type for each way a file can be broken
        raise NotALibroWorkbook("The file is not a readable .xlsx workbook") from error

    book = ReadBook()
    try:
        book.incomes = _read_sheet(workbook, INCOME_SHEET, INCOMES, INCOME_COLUMNS, INCOME_ATTRIBUTES, book.errors)
        book.expenses = _read_sheet(workbook, EXPENSE_SHEET, EXPENSES, EXPENSE_COLUMNS, EXPENSE_ATTRIBUTES, book.errors)
    finally:
        workbook.close()

    for row in book.incomes:
        book.errors.extend(_income_errors(row))
    _flag_repeated_numbers(book)
    for row in book.expenses:
        book.errors.extend(_expense_errors(row))
    book.errors.sort(key=lambda issue: (issue.sheet != INCOMES, issue.row or 0))
    return book


# --- who the other party is ---


def party_country(row: FileRow) -> str | None:
    """The ISO country of the NIF columns: the country when given, Spain for a NIF with no type (ContaSimple and our
    own export leave both empty), the prefix's country for an EU VAT number (type 02) with none."""
    country, kind, identification = row["nif_pais"], row["nif_tipo"], row["nif_id"]
    if country is not None:
        return country.upper()
    if identification is None:
        return None
    if kind is None:
        return HOME_COUNTRY
    if kind == "02":
        prefix = normalise_vat(identification)[:2]
        for iso, vat_prefix in EU_VAT_PREFIX.items():
            if vat_prefix == prefix:
                return iso
    return None


# --- errors of a row (task 1.3) ---


def _too_long(row: FileRow) -> bool:
    number = row.number
    return (
        (row.name is not None and len(row.name) > NAME_COLUMN_MAX)
        or (row["nif_id"] is not None and len(row["nif_id"]) > TAX_ID_COLUMN_MAX)
        or (number is not None and len(number) > NUMBER_COLUMN_MAX)
    )


def _common_errors(row: FileRow) -> list[ImportErrorReason]:
    reasons: list[ImportErrorReason] = []
    country = party_country(row)
    if (
        (row["nif_tipo"] is not None and row["nif_tipo"] not in IDENTIFICATION_TYPES)
        or (row["nif_pais"] is not None and not COUNTRY_PATTERN.match(row["nif_pais"].upper()))
        or (row["clave"] is not None and row["clave"] not in OPERATION_KEYS)
        or (row["tipo_factura"] is not None and row["tipo_factura"] not in INVOICE_TYPES_READ)
        or _periodo(row) is None
    ):
        reasons.append(ImportErrorReason.CODE_UNKNOWN)
    if _too_long(row):
        reasons.append(ImportErrorReason.FIELD_TOO_LONG)
    if not vat_matches_country(country, row["nif_id"]):
        reasons.append(ImportErrorReason.TAX_ID_COUNTRY_MISMATCH)
    return reasons


def _nonzero(value: Decimal | None) -> bool:
    return value is not None and value != 0


def _income_errors(row: FileRow) -> list[Issue]:
    reasons = _common_errors(row)
    concept, qualification, exempt = row["concepto"], row["calificacion"], row["exenta"]
    if (
        (concept is not None and concept not in INCOME_CONCEPTS)
        or (qualification is not None and qualification not in QUALIFICATIONS)
        or (exempt is not None and exempt not in EXEMPTION_CAUSES)
        or (qualification is None and exempt is None)
    ):
        reasons.append(ImportErrorReason.CODE_UNKNOWN)
    if (
        _nonzero(row["recargo_tipo"])
        or _nonzero(row["recargo_cuota"])
        or any(row[a] is not None for a in ("cobro_fecha", "cobro_importe", "cobro_medio", "cobro_medio_id"))
        or row["clave"] == "07"
    ):
        reasons.append(ImportErrorReason.UNSUPPORTED_COLUMN)
    if row["numero"] is None:
        reasons.append(ImportErrorReason.INVOICE_NUMBER_MISSING)
    return [Issue(INCOMES, row.row, reason, row.number, row.name) for reason in dict.fromkeys(reasons)]


def _flag_repeated_numbers(book: ReadBook) -> None:
    seen: dict[str, list[FileRow]] = {}
    for row in book.incomes:
        if row["numero"] is not None:
            seen.setdefault(row["numero"], []).append(row)
    for rows in seen.values():
        if len(rows) > 1:
            book.errors.extend(
                Issue(INCOMES, r.row, ImportErrorReason.INVOICE_NUMBER_DUPLICATE, r.number, r.name) for r in rows
            )


def _expense_errors(row: FileRow) -> list[Issue]:
    reasons = _common_errors(row)
    concept = row["concepto"]
    if concept is not None and concept not in EXPENSE_CONCEPTS:
        reasons.append(ImportErrorReason.CODE_UNKNOWN)
    if (
        _nonzero(row["recargo_tipo"])
        or _nonzero(row["recargo_cuota"])
        or _nonzero(row["tipo_retencion"])
        or _nonzero(row["importe_retenido"])
        or any(row[a] is not None for a in ("pago_fecha", "pago_importe", "pago_medio", "pago_medio_id"))
        or row["clave"] == "07"
        or row["deducible_periodo_posterior"] == "S"
    ):
        reasons.append(ImportErrorReason.UNSUPPORTED_COLUMN)
    if _deductible(row).inconsistent:
        reasons.append(ImportErrorReason.DEDUCTIBLE_INCONSISTENT)
    return [Issue(EXPENSES, row.row, reason, row.number, row.name) for reason in dict.fromkeys(reasons)]


# --- the quarter a row says it belongs to ---


def _periodo(row: FileRow) -> tuple[int, int] | None:
    """(year, quarter) from Ejercicio and Periodo (`1T` to `4T`, or a month `01` to `12`), None when unreadable."""
    year_text, period = row["ejercicio"], row["periodo"]
    if year_text is None or period is None or not year_text.isdigit():
        return None
    year = int(year_text)
    match = QUARTER_PATTERN.match(period.upper())
    if match:
        return year, int(match.group(1))
    if period.isdigit() and 1 <= int(period) <= 12:
        return year, (int(period) - 1) // 3 + 1
    return None


def quarter_of(day: date) -> tuple[int, int]:
    return day.year, (day.month - 1) // 3 + 1


# --- the deductible percentage of a gasto ---


@dataclass(frozen=True)
class Deductible:
    percentage: Decimal
    rounded: bool = False
    inconsistent: bool = False


def _deductible(row: FileRow) -> Deductible:
    """The one percentage the app keeps for base and cuota, from the file's two deductible amounts.

    Empty or zero Gasto deducible is 0 %, equal to the base is 100 %. Anything else is the ratio rounded to a whole
    percent (capped at 100: ContaSimple's sample has deductible amounts above the base) and `rounded` is set when
    that percentage does not give the file's amount back. When the file's deductible cuota is not the same share of
    its cuota, the row cannot be one percentage (`inconsistent`).
    """
    deductible_base, base = row["gasto_deducible"], row["base_imponible"]
    cuota, deductible_cuota = row["cuota_soportada"], row["cuota_deducible"]
    if base is None:
        return Deductible(Decimal("100"))  # the amount error is reported on its own
    if deductible_base is None or deductible_base == 0:
        percentage = Decimal("0")
    elif base == 0:
        percentage = HUNDRED
    else:
        ratio = (deductible_base / base * HUNDRED).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        percentage = min(max(ratio, Decimal("0")), HUNDRED)
    rounded = (
        deductible_base is not None
        and deductible_base != 0
        and money(base * percentage / HUNDRED) != deductible_base
    )
    inconsistent = False
    if cuota is not None and cuota != 0 and deductible_cuota is not None:
        expected = money(cuota * percentage / HUNDRED)
        inconsistent = abs(deductible_cuota - expected) > Decimal("0.01")
    return Deductible(percentage, rounded, inconsistent)


# --- mapping a row to ledger values (tasks 2.2 to 2.4) ---


@dataclass(frozen=True)
class MappedIncome:
    """What `Income` would hold, beside the file's own figures the reconciliation compares."""

    row: FileRow
    invoice_number: str
    issue_date: date
    client_name: str
    client_tax_id: str | None
    client_country: str | None
    base_amount: Decimal
    iva_rate: Decimal
    irpf_withholding_rate: Decimal
    operation_type: OperationType
    category: IncomeCategory
    # The period the file says (Ejercicio and Periodo), and the file's figures.
    file_period: tuple[int, int]
    file_ingreso: Decimal
    file_cuota: Decimal


@dataclass(frozen=True)
class MappedExpense:
    row: FileRow
    expense_date: date
    provider_name: str
    provider_tax_id: str | None
    provider_country: str | None
    invoice_number: str | None
    invoice_type: InvoiceType
    base_amount: Decimal
    iva_rate: Decimal
    deductible_percentage: Decimal
    operation_type: OperationType
    category: ExpenseCategory
    file_period: tuple[int, int]
    file_gasto_deducible: Decimal
    file_cuota_deducible: Decimal


def _warning(row: FileRow, reason: ImportWarningReason) -> Issue:
    return Issue(row.sheet, row.row, reason, row.number, row.name)


def _party_warnings(row: FileRow) -> list[Issue]:
    warnings: list[Issue] = []
    if row.name is not None and len(row.name) >= NAME_MAX:
        warnings.append(_warning(row, ImportWarningReason.NAME_TRUNCATED))
    country, identification = party_country(row), row["nif_id"]
    if (
        identification is not None
        and country is not None
        and country != HOME_COUNTRY
        and country not in EU_VAT_PREFIX
        and row["nif_tipo"] != "02"
    ):
        warnings.append(_warning(row, ImportWarningReason.TAX_ID_NOT_VAT))
    return warnings


def _period_warnings(row: FileRow, day: date) -> list[Issue]:
    return [_warning(row, ImportWarningReason.PERIOD_DIFFERS)] if _periodo(row) != quarter_of(day) else []


def map_income(row: FileRow) -> tuple[MappedIncome, list[Issue]]:
    """The income a row without errors becomes, and its warnings."""
    warnings = _party_warnings(row)
    issue_date, base = row["fecha_expedicion"], row["base_imponible"]
    period = _periodo(row)
    assert issue_date is not None and base is not None and period is not None  # guaranteed by the row's errors

    qualification, exempt = row["calificacion"], row["exenta"]
    if qualification == QUALIFICATION_TAXABLE:
        operation = OperationType.TAXABLE
    elif qualification == QUALIFICATION_REVERSE_CHARGE:
        operation = OperationType.REVERSE_CHARGE
    elif qualification in (QUALIFICATION_NON_SUBJECT, "N1"):
        operation = OperationType.NON_SUBJECT
    else:
        # Sujeta y exenta: the app has no field for the cause (E1 to E6).
        operation = OperationType.EXEMPT
        warnings.append(_warning(row, ImportWarningReason.OPERATION_TYPE_ASSUMED))
        assert exempt is not None

    rate = row["tipo_iva"] or ZERO
    iva_rate = rate if operation == OperationType.TAXABLE else ZERO
    if operation == OperationType.TAXABLE and money(base * rate / HUNDRED) != (row["cuota_iva"] or ZERO):
        warnings.append(_warning(row, ImportWarningReason.CUOTA_DIFFERS))
    warnings.extend(_period_warnings(row, issue_date))

    mapped = MappedIncome(
        row=row,
        invoice_number=row["numero"] or "",
        issue_date=issue_date,
        client_name=row.name or "-",
        client_tax_id=row["nif_id"],
        client_country=party_country(row),
        base_amount=base,
        iva_rate=iva_rate,
        irpf_withholding_rate=row["tipo_retencion"] or ZERO,
        operation_type=operation,
        category=INCOME_ACCOUNT_BY_CONCEPT[row["concepto"] or "I01"],
        file_period=period,
        file_ingreso=row["ingreso_computable"] or ZERO,
        file_cuota=row["cuota_iva"] or ZERO,
    )
    return mapped, warnings


def map_expense(row: FileRow) -> tuple[MappedExpense, list[Issue]]:
    """The gasto a row without errors becomes, and its warnings."""
    warnings = _party_warnings(row)
    expense_date, base = row["fecha_expedicion"], row["base_imponible"]
    period = _periodo(row)
    assert expense_date is not None and base is not None and period is not None

    concept = row["concepto"]
    rate = row["tipo_iva"] or ZERO
    invoice_type = InvoiceType.F2 if row["tipo_factura"] == "F2" else InvoiceType.F1
    amortization = concept in AMORTIZATION_CONCEPTS

    if row["inversion_sujeto_pasivo"] == "S":
        operation = OperationType.REVERSE_CHARGE
    elif amortization:
        operation = OperationType.NON_SUBJECT
    elif rate > 0:
        operation = OperationType.TAXABLE
    else:
        # A 0 % row with no reverse-charge flag: the file does not say why it carries no IVA.
        operation = OperationType.NON_SUBJECT if invoice_type == InvoiceType.F2 else OperationType.TAXABLE
        warnings.append(_warning(row, ImportWarningReason.OPERATION_TYPE_ASSUMED))

    if operation == OperationType.TAXABLE and money(base * rate / HUNDRED) != (row["cuota_soportada"] or ZERO):
        warnings.append(_warning(row, ImportWarningReason.CUOTA_DIFFERS))

    deductible = _deductible(row)
    if deductible.rounded:
        warnings.append(_warning(row, ImportWarningReason.DEDUCTIBLE_ROUNDED))

    if concept is None:
        category = ExpenseCategory.A629  # a row that is not deductible has no concept; "Otros servicios"
        warnings.append(_warning(row, ImportWarningReason.ACCOUNT_DEFAULTED))
    else:
        category = EXPENSE_ACCOUNT_BY_CONCEPT[concept]
        if expense_accounts_for(concept) != 1:
            warnings.append(_warning(row, ImportWarningReason.ACCOUNT_DEFAULTED))
    warnings.extend(_period_warnings(row, expense_date))

    mapped = MappedExpense(
        row=row,
        expense_date=expense_date,
        provider_name=row.name or "-",
        provider_tax_id=row["nif_id"],
        provider_country=party_country(row),
        invoice_number=row["numero_factura"],
        invoice_type=invoice_type,
        base_amount=base,
        iva_rate=rate if operation in (OperationType.TAXABLE, OperationType.REVERSE_CHARGE) else ZERO,
        deductible_percentage=deductible.percentage,
        operation_type=operation,
        category=category,
        file_period=period,
        file_gasto_deducible=row["gasto_deducible"] or ZERO,
        file_cuota_deducible=row["cuota_deducible"] or ZERO,
    )
    return mapped, warnings


# --- the file's name (task 2.4) ---

_FILE_NAME = re.compile(r"^\d{4}([A-Za-z0-9]{9})T", re.ASCII)


def file_name_nif(file_name: str | None) -> str | None:
    """The NIF in a name like `2026Z3258831NTName.xlsx`, None when the name does not follow the pattern."""
    match = _FILE_NAME.match(file_name or "")
    return match.group(1).upper() if match else None


def entity_nif_warning(file_name: str | None, entity_nif: str) -> Issue | None:
    found = file_name_nif(file_name)
    if found is None or found == normalise_vat(entity_nif):
        return None
    return Issue(None, None, ImportWarningReason.ENTITY_NIF_DIFFERS, None, None)
