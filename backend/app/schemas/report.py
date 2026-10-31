import uuid
from datetime import date
from decimal import Decimal
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel


class Modelo130Summary(BaseModel):
    period: str
    ingresos_computables: Decimal
    gastos_deducibles: Decimal
    # The part of gastos_deducibles that comes from asset amortization.
    amortizaciones: Decimal
    rendimiento_neto: Decimal
    deduccion_dificil_justificacion: Decimal
    base_pago_fraccionado: Decimal
    pago_fraccionado: Decimal
    retenciones_soportadas: Decimal
    pagos_trimestres_anteriores: Decimal
    a_ingresar: Decimal


class IvaRateLine(BaseModel):
    rate: Decimal
    base: Decimal
    cuota: Decimal


class Modelo303Summary(BaseModel):
    period: str
    devengado: list[IvaRateLine]
    soportado: list[IvaRateLine]
    total_devengado: Decimal
    # Full base of the taxable expenses, before deductible_percentage is applied to the cuota.
    total_soportado_base: Decimal
    total_soportado_deducible: Decimal
    resultado: Decimal
    operaciones_exentas: Decimal
    operaciones_no_sujetas: Decimal
    inversion_sujeto_pasivo_ingresos: Decimal
    inversion_sujeto_pasivo_gastos: Decimal


class Modelo390Summary(BaseModel):
    year: int
    devengado: list[IvaRateLine]
    soportado: list[IvaRateLine]
    total_devengado: Decimal
    total_soportado_base: Decimal
    total_soportado_deducible: Decimal
    resultado: Decimal
    operaciones_exentas: Decimal
    operaciones_no_sujetas: Decimal
    inversion_sujeto_pasivo_ingresos: Decimal
    inversion_sujeto_pasivo_gastos: Decimal
    trimestres: list[Modelo303Summary]


class Modelo349ReviewReason(StrEnum):
    """Why a non-subject income could not be placed on Modelo 349 without the user's help."""

    MISSING_COUNTRY = "missing_country"
    MISSING_VAT_NUMBER = "missing_vat_number"
    VAT_PREFIX_MISMATCH = "vat_prefix_mismatch"


class Modelo349Operator(BaseModel):
    country: str
    # Normalised: upper case, no spaces, dots or hyphens, with the country's VAT prefix.
    vat_number: str
    name: str
    # Only services provided (S) are modelled; a field so other keys can be added later.
    clave: Literal["S"]
    base: Decimal
    operaciones: int
    # The operator's total is zero or negative: AEAT takes such a correction as a rectification.
    revisar: bool


class Modelo349ReviewItem(BaseModel):
    income_id: uuid.UUID
    invoice_number: str
    issue_date: date
    client_name: str
    reason: Modelo349ReviewReason


class Modelo349Summary(BaseModel):
    period: str
    operadores: list[Modelo349Operator]
    total_base: Decimal
    total_operadores: int
    # Incomes left out of every operator until the user completes them.
    revisar: list[Modelo349ReviewItem]
