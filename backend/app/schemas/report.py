from decimal import Decimal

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
