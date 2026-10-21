from decimal import Decimal

from pydantic import BaseModel


class Modelo130Summary(BaseModel):
    period: str
    ingresos_computables: Decimal
    gastos_deducibles: Decimal
    rendimiento_neto: Decimal
    pago_fraccionado: Decimal
    retenciones_soportadas: Decimal
    a_ingresar: Decimal


class Modelo303Summary(BaseModel):
    period: str
    iva_repercutido: Decimal
    iva_soportado: Decimal
    resultado: Decimal
