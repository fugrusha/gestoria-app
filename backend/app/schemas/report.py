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
    # AEAT's casilla 02 (gastos_deducibles plus the deduction) and casilla 03 (ingresos minus 02, signed, not
    # floored). See ai-docs/casilla-research.md.
    gastos_casilla_02: Decimal
    rendimiento_casilla_03: Decimal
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
    """Why an income or a gasto could not be placed on Modelo 349 without the user's help."""

    MISSING_COUNTRY = "missing_country"
    MISSING_VAT_NUMBER = "missing_vat_number"
    VAT_PREFIX_MISMATCH = "vat_prefix_mismatch"


class Modelo349Operator(BaseModel):
    country: str
    # Normalised: upper case, no spaces, dots or hyphens, with the country's VAT prefix.
    vat_number: str
    name: str
    # S: services the entity provides (incomes). I: services it buys (gastos).
    clave: Literal["S", "I"]
    base: Decimal
    operaciones: int
    # The operator's total is zero or negative: AEAT takes such a correction as a rectification.
    revisar: bool


class Modelo349Total(BaseModel):
    """The operators of one key. Never added across keys: S and I are different declarations of IVA."""

    clave: Literal["S", "I"]
    base: Decimal
    operadores: int


class Modelo349ReviewItem(BaseModel):
    """An income (key S) or a gasto (key I) left out of every operator until the user completes it."""

    source: Literal["income", "expense"]
    entry_id: uuid.UUID
    # The invoice number: always there for an income, optional for a gasto.
    reference: str | None
    date: date
    # The client of an income, the provider of a gasto.
    party_name: str
    reason: Modelo349ReviewReason


class Modelo349Summary(BaseModel):
    period: str
    operadores: list[Modelo349Operator]
    # Always one entry for S and one for I, zero when the key has no operators.
    totales: list[Modelo349Total]
    revisar: list[Modelo349ReviewItem]
