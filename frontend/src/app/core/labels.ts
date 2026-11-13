import type { components } from '../api/schema';
import type { TranslationKey } from './i18n';

type ExpenseCategory = components['schemas']['ExpenseCategory'];
type OperationType = components['schemas']['OperationType'];
type AmortizationMethod = components['schemas']['AmortizationMethod'];
type InvoiceType = components['schemas']['InvoiceType'];

/** Display names of the stored enum values, as translation keys. The stored value is unchanged. */
export const CATEGORY_LABELS: Record<ExpenseCategory, TranslationKey> = {
  alquiler: 'category.alquiler',
  suministros: 'category.suministros',
  material_oficina: 'category.material_oficina',
  cuota_autonomos: 'category.cuota_autonomos',
  servicios_profesionales: 'category.servicios_profesionales',
  dietas_y_manutencion: 'category.dietas_y_manutencion',
  desplazamientos: 'category.desplazamientos',
  seguros: 'category.seguros',
  publicidad_y_marketing: 'category.publicidad_y_marketing',
  software_y_suscripciones: 'category.software_y_suscripciones',
  formacion: 'category.formacion',
  amortizaciones: 'category.amortizaciones',
  otros_gastos: 'category.otros_gastos',
};

export const OPERATION_LABELS: Record<OperationType, TranslationKey> = {
  taxable: 'operation.taxable',
  exempt: 'operation.exempt',
  non_subject: 'operation.non_subject',
  reverse_charge: 'operation.reverse_charge',
};

export const INVOICE_TYPE_LABELS: Record<InvoiceType, TranslationKey> = {
  F1: 'expenses.invoiceType.f1',
  F2: 'expenses.invoiceType.f2',
};

export const AMORTIZATION_LABELS: Record<AmortizationMethod, TranslationKey> = {
  monthly: 'amortization.monthly',
  quarterly: 'amortization.quarterly',
  full_year: 'amortization.full_year',
};

/** What each method does in the year of acquisition; every later year counts a quarter of the annual amount per quarter. */
export const AMORTIZATION_DESCRIPTIONS: Record<AmortizationMethod, TranslationKey> = {
  monthly: 'amortization.monthly.description',
  quarterly: 'amortization.quarterly.description',
  full_year: 'amortization.full_year.description',
};
