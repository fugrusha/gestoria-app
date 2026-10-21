from enum import StrEnum


class ExpenseCategory(StrEnum):
    """Fixed gasto categories, mirroring ContaSimple's own picklist and
    mapped informally to AEAT's deductible-expense boxes."""

    ALQUILER = "alquiler"
    SUMINISTROS = "suministros"
    MATERIAL_OFICINA = "material_oficina"
    CUOTA_AUTONOMOS = "cuota_autonomos"
    SERVICIOS_PROFESIONALES = "servicios_profesionales"
    DIETAS_Y_MANUTENCION = "dietas_y_manutencion"
    DESPLAZAMIENTOS = "desplazamientos"
    SEGUROS = "seguros"
    PUBLICIDAD_Y_MARKETING = "publicidad_y_marketing"
    SOFTWARE_Y_SUSCRIPCIONES = "software_y_suscripciones"
    FORMACION = "formacion"
    AMORTIZACIONES = "amortizaciones"
    OTROS_GASTOS = "otros_gastos"
