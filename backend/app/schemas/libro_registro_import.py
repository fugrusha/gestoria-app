from decimal import Decimal
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel

ImportSheet = Literal["ingresos", "gastos"]


class ImportErrorReason(StrEnum):
    """Why a row blocks the whole file. A file that is not a libro registro workbook, or is too large, is refused
    before any row is read (422 and 413), so those two are not rows' reasons."""

    DATE_INVALID = "date_invalid"
    AMOUNT_INVALID = "amount_invalid"
    CODE_UNKNOWN = "code_unknown"
    UNSUPPORTED_COLUMN = "unsupported_column"
    FIELD_TOO_LONG = "field_too_long"
    INVOICE_NUMBER_MISSING = "invoice_number_missing"
    INVOICE_NUMBER_DUPLICATE = "invoice_number_duplicate"
    TAX_ID_COUNTRY_MISMATCH = "tax_id_country_mismatch"
    DEDUCTIBLE_INCONSISTENT = "deductible_inconsistent"


class ImportWarningReason(StrEnum):
    """Why a row is imported with a stated default, or a note about the file; never blocks."""

    ACCOUNT_DEFAULTED = "account_defaulted"
    OPERATION_TYPE_ASSUMED = "operation_type_assumed"
    CUOTA_DIFFERS = "cuota_differs"
    DEDUCTIBLE_ROUNDED = "deductible_rounded"
    NAME_TRUNCATED = "name_truncated"
    TAX_ID_NOT_VAT = "tax_id_not_vat"
    PERIOD_DIFFERS = "period_differs"
    ENTITY_NIF_DIFFERS = "entity_nif_differs"


class ReconciliationCause(StrEnum):
    """What puts a row against a difference of the reconciliation."""

    CUOTA_DIFFERS = "cuota_differs"
    DEDUCTIBLE_ROUNDED = "deductible_rounded"
    PERIOD_DIFFERS = "period_differs"
    DIFFERENT = "different"


class ReconciliationKey(StrEnum):
    INGRESOS_COMPUTABLES = "ingresos_computables"
    GASTOS_DEDUCIBLES = "gastos_deducibles"
    DEVENGADO_BASE = "devengado_base"
    DEVENGADO_CUOTA = "devengado_cuota"
    SOPORTADO_BASE = "soportado_base"
    SOPORTADO_CUOTA = "soportado_cuota"


class ImportRowError(BaseModel):
    sheet: ImportSheet
    row: int
    reason: ImportErrorReason
    # The invoice number and the client's or provider's name, to find the row by something other than its position.
    number: str | None
    name: str | None


class ImportRowWarning(BaseModel):
    # The warning about the file's name has no sheet and no row.
    sheet: ImportSheet | None
    row: int | None
    reason: ImportWarningReason
    number: str | None
    name: str | None


class ImportSheetCounts(BaseModel):
    read: int
    new: int
    already_present: int
    different: int


class ImportCounts(BaseModel):
    ingresos: ImportSheetCounts
    gastos: ImportSheetCounts


class ImportDifferentRow(BaseModel):
    """An income already in the ledger under the same number that disagrees with the file; left as it is."""

    sheet: ImportSheet
    row: int
    number: str | None
    name: str | None
    # What disagrees: the client's name or tax id, the base amount, the issue date.
    fields: list[Literal["client", "base", "date"]]


class ReconciliationRow(BaseModel):
    sheet: ImportSheet
    row: int
    number: str | None
    name: str | None
    cause: ReconciliationCause


class ReconciliationFigure(BaseModel):
    key: ReconciliationKey
    # The IVA rate of a 303 figure; empty for the two Modelo 130 figures.
    rate: Decimal | None
    file: Decimal
    app: Decimal
    # app minus file, so a cuota one cent below the app's is 0.01.
    difference: Decimal
    # The rows that explain a difference; empty when there is none, or when nothing the import knows explains it.
    rows: list[ReconciliationRow]


class ReconciliationQuarter(BaseModel):
    year: int
    quarter: int
    matches: bool
    figures: list[ReconciliationFigure]


class LibroImportReport(BaseModel):
    """The same body for a dry run and a real run; only `saved` tells them apart."""

    dry_run: bool
    saved: bool
    counts: ImportCounts
    errors: list[ImportRowError]
    warnings: list[ImportRowWarning]
    different: list[ImportDifferentRow]
    reconciliation: list[ReconciliationQuarter]


class LibroImportRejected(BaseModel):
    """Body of the 413 and 422 answers: the file could not even be read."""

    reason: Literal["file_too_large", "not_a_libro_workbook"]
    detail: str
