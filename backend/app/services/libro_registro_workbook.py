"""Writes a `LibroBook` as the `.xlsx` AEAT's Pre130, Pre303 and Renta WEB import.

The layout is one data table per sheet (header texts and column order from rows 7 and 8 of AEAT's design workbook
`ai-docs/aeat-design/LSI.xlsx`, grouped headers merged as in the sample file), so a layout surprise from AEAT's
validation service is a data edit here. Cell types follow the sample: amounts are numeric cells with a two-decimal
format, dates are real dates formatted dd/mm/yyyy, everything else is text. Amounts are written from the stored
decimals quantized to the cent, so no float residue such as `10375.799999999999` reaches the file.
"""

import io
import re
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Any

import xlsxwriter

from app.core.eu import normalise_vat
from app.core.libro_registro import MAX_FILE_BYTES
from app.core.money import money
from app.models.entity import LegalEntity
from app.services.libro_registro import LibroBook

INCOME_SHEET = "EXPEDIDAS_INGRESOS"
EXPENSE_SHEET = "RECIBIDAS_GASTOS"
BOOK_TYPE = "T"  # all books unified for IRPF and IVA in one file
FIRST_DATA_ROW = 2  # zero-based: the two header rows come first

TEXT, INTEGER, MONEY, DATE = "text", "integer", "money", "date"

_widths = {TEXT: 14, INTEGER: 10, MONEY: 14, DATE: 13}


class FileTooLarge(Exception):
    """The workbook would exceed AEAT's 4 MB import limit."""


@dataclass(frozen=True)
class Column:
    """One column of a sheet. `field` names the row attribute, or is a function of the row; None means AEAT's
    column exists but the app never fills it. `group` is the merged top header above consecutive columns that
    share it; a column with no group is merged over both header rows."""

    title: str
    kind: str = TEXT
    field: str | Callable[[Any], Any] | None = None
    group: str | None = None
    width: int | None = None


def _identification(part: str) -> Callable[[Any], str | None]:
    return lambda row: getattr(row.identificacion, part) if row.identificacion is not None else None


def _activity(part: str) -> Callable[[Any], str | None]:
    return lambda row: getattr(row.actividad, part)


_AUTOLIQUIDACION = "Autoliquidación"
_ACTIVIDAD = "Actividad"
_COBRO = "Cobro (Operación Criterio de Caja)"
_PAGO = "Pago (Operación Criterio de Caja)"
_INMUEBLE = "Inmueble"

INCOME_COLUMNS: list[Column] = [
    Column("Ejercicio", INTEGER, "ejercicio", _AUTOLIQUIDACION, 10),
    Column("Periodo", TEXT, "periodo", _AUTOLIQUIDACION, 9),
    Column("Código", TEXT, _activity("codigo"), _ACTIVIDAD, 8),
    Column("Tipo", TEXT, _activity("tipo"), _ACTIVIDAD, 8),
    Column("Grupo o Epígrafe del IAE", TEXT, _activity("epigrafe"), _ACTIVIDAD, 12),
    Column("Tipo de\nFactura", TEXT, "tipo_factura", width=10),
    Column("Concepto de\nIngreso", TEXT, "concepto", width=12),
    Column("Ingreso\nComputable", MONEY, "ingreso_computable", width=14),
    Column("Fecha\nExpedición", DATE, "fecha_expedicion", width=13),
    Column("Fecha\nOperación", DATE, None, width=13),
    Column("Serie", TEXT, None, "Identificación de la Factura", 10),
    Column("Número", TEXT, "numero", "Identificación de la Factura", 16),
    Column("Número-Final", TEXT, None, "Identificación de la Factura", 14),
    Column("Tipo", TEXT, _identification("tipo"), "NIF Destinatario", 8),
    Column("Código País", TEXT, _identification("pais"), "NIF Destinatario", 12),
    Column("Identificación", TEXT, _identification("id"), "NIF Destinatario", 18),
    Column("Nombre\nDestinatario", TEXT, "nombre", width=30),
    Column("Clave de\nOperación", TEXT, "clave", width=11),
    Column("Calificación de la\nOperación", TEXT, "calificacion", width=16),
    Column("Operación\nExenta", TEXT, None, width=11),
    Column("Total\nFactura", MONEY, "total_factura", width=14),
    Column("Base Imponible", MONEY, "base_imponible", width=14),
    Column("Tipo\nde IVA", MONEY, "tipo_iva", width=9),
    Column("Cuota IVA\nRepercutida", MONEY, "cuota_iva", width=14),
    Column("Tipo de\nRecargo Eq.", MONEY, None, width=10),
    Column("Cuota\nRecargo Eq.", MONEY, None, width=12),
    Column("Fecha", DATE, None, _COBRO, 12),
    Column("Importe", MONEY, None, _COBRO, 12),
    Column("Medio Utilizado", TEXT, None, _COBRO, 14),
    Column("Identificación Medio Utilizado", TEXT, None, _COBRO, 18),
    Column("Tipo Retención\ndel IRPF", MONEY, "tipo_retencion", width=14),
    Column("Importe Retenido\ndel IRPF", MONEY, "importe_retenido", width=16),
    Column("Registro Acuerdo\nFacturación", TEXT, None, width=16),
    Column("Situación", TEXT, None, _INMUEBLE, 10),
    Column("Referencia Catastral", TEXT, None, _INMUEBLE, 18),
    Column("Referencia Externa", TEXT, None, width=18),
]

EXPENSE_COLUMNS: list[Column] = [
    Column("Ejercicio", INTEGER, "ejercicio", _AUTOLIQUIDACION, 10),
    Column("Periodo", TEXT, "periodo", _AUTOLIQUIDACION, 9),
    Column("Código", TEXT, _activity("codigo"), _ACTIVIDAD, 8),
    Column("Tipo", TEXT, _activity("tipo"), _ACTIVIDAD, 8),
    Column("Grupo o Epígrafe del IAE", TEXT, _activity("epigrafe"), _ACTIVIDAD, 12),
    Column("Tipo de Factura", TEXT, "tipo_factura", width=10),
    Column("Concepto de\nGasto", TEXT, "concepto", width=12),
    Column("Gasto deducible", MONEY, "gasto_deducible", width=14),
    Column("Fecha\nExpedición", DATE, "fecha_expedicion", width=13),
    Column("Fecha\nOperación", DATE, None, width=13),
    Column("(Serie-Número)", TEXT, "numero_factura", "Identificación Factura del Expedidor", 22),
    Column("Número-Final", TEXT, None, "Identificación Factura del Expedidor", 14),
    Column("Fecha\nRecepción", DATE, "fecha_recepcion", width=13),
    Column("Número\nRecepción", TEXT, "numero_recepcion", width=12),
    Column("Número\nRecepción Final", TEXT, None, width=14),
    Column("Tipo", TEXT, _identification("tipo"), "NIF Expedidor", 8),
    Column("Código País", TEXT, _identification("pais"), "NIF Expedidor", 12),
    Column("Identificación", TEXT, _identification("id"), "NIF Expedidor", 18),
    Column("Nombre\nExpedidor", TEXT, "nombre", width=30),
    Column("Clave de\nOperación", TEXT, "clave", width=11),
    Column("Bien de\nInversión", TEXT, "bien_inversion", width=10),
    Column("Inversión del\nSujeto Pasivo", TEXT, "inversion_sujeto_pasivo", width=13),
    Column("Deducible en Periodo\nPosterior", TEXT, "deducible_periodo_posterior", width=16),
    Column("Ejercicio", INTEGER, None, "Periodo Deducción", 10),
    Column("Periodo", TEXT, None, "Periodo Deducción", 9),
    Column("Total\nFactura", MONEY, "total_factura", width=14),
    Column("Base\nImponible", MONEY, "base_imponible", width=14),
    Column("Tipo\nde IVA", MONEY, "tipo_iva", width=9),
    Column("Cuota IVA\nSoportado", MONEY, "cuota_soportada", width=14),
    Column("Cuota\nDeducible", MONEY, "cuota_deducible", width=14),
    Column("Tipo de\nRecargo Eq.", MONEY, None, width=10),
    Column("Cuota\nRecargo Eq.", MONEY, None, width=12),
    Column("Fecha", DATE, None, _PAGO, 12),
    Column("Importe", MONEY, None, _PAGO, 12),
    Column("Medio Utilizado", TEXT, None, _PAGO, 14),
    Column("Identificación Medio Utilizado", TEXT, None, _PAGO, 18),
    Column("Tipo Retención\ndel IRPF", MONEY, None, width=14),
    Column("Importe Retenido\ndel IRPF", MONEY, None, width=16),
    Column("Registro Acuerdo\nFacturación", TEXT, None, width=16),
    Column("Situación", TEXT, None, _INMUEBLE, 10),
    Column("Referencia Catastral", TEXT, None, _INMUEBLE, 18),
    Column("Referencia Externa", TEXT, None, width=18),
]


def _value(column: Column, row: Any) -> Any:
    if column.field is None:
        return None
    if callable(column.field):
        return column.field(row)
    return getattr(row, column.field)


def _write_sheet(workbook: xlsxwriter.Workbook, name: str, columns: list[Column], rows: list[Any]) -> None:
    sheet = workbook.add_worksheet(name)
    header = workbook.add_format(
        {"bold": True, "text_wrap": True, "align": "center", "valign": "vcenter", "border": 1, "bg_color": "#DDEBF7"}
    )
    formats = {
        TEXT: workbook.add_format({"num_format": "@"}),
        INTEGER: workbook.add_format({"num_format": "0"}),
        MONEY: workbook.add_format({"num_format": "0.00"}),
        DATE: workbook.add_format({"num_format": "dd/mm/yyyy"}),
    }

    index = 0
    while index < len(columns):
        column = columns[index]
        if column.group is None:
            sheet.merge_range(0, index, 1, index, column.title, header)
            index += 1
            continue
        end = index
        while end + 1 < len(columns) and columns[end + 1].group == column.group:
            end += 1
        if end == index:
            sheet.write(0, index, column.group, header)
        else:
            sheet.merge_range(0, index, 0, end, column.group, header)
        for position in range(index, end + 1):
            sheet.write(1, position, columns[position].title, header)
        index = end + 1

    for position, column in enumerate(columns):
        sheet.set_column(position, position, column.width or _widths[column.kind], formats[column.kind])
    sheet.set_row(0, 30)
    sheet.set_row(1, 30)

    for offset, row in enumerate(rows):
        for position, column in enumerate(columns):
            value = _value(column, row)
            if value is None:
                continue
            target = FIRST_DATA_ROW + offset
            match column.kind:
                case "money":
                    # The one conversion the library needs, from a value already exact to the cent.
                    sheet.write_number(target, position, float(money(Decimal(value))), formats[MONEY])
                case "integer":
                    sheet.write_number(target, position, int(value), formats[INTEGER])
                case "date":
                    sheet.write_datetime(
                        target, position, datetime(value.year, value.month, value.day), formats[DATE]
                    )
                case _:
                    sheet.write_string(target, position, str(value), formats[TEXT])


def build_workbook(book: LibroBook) -> bytes:
    """The two-sheet workbook for a book, in AEAT's column order. Raises `FileTooLarge` over 4 MB."""
    output = io.BytesIO()
    workbook = xlsxwriter.Workbook(output, {"in_memory": True})
    _write_sheet(workbook, INCOME_SHEET, INCOME_COLUMNS, book.income_rows)
    _write_sheet(workbook, EXPENSE_SHEET, EXPENSE_COLUMNS, book.expense_rows)
    workbook.close()
    content = output.getvalue()
    if len(content) > MAX_FILE_BYTES:
        raise FileTooLarge
    return content


_NOT_LETTER_OR_DIGIT = re.compile(r"[\W_]+", re.UNICODE)


def file_name(entity: LegalEntity, year: int) -> str:
    """`<year><NIF>T<name>.xlsx`, the name reduced to the entity's letters and digits."""
    short_name = _NOT_LETTER_OR_DIGIT.sub("", entity.name)
    return f"{year}{normalise_vat(entity.nif)}{BOOK_TYPE}{short_name}.xlsx"

