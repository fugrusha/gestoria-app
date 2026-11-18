import type { components } from '../api/schema';
import type { TranslationKey } from './i18n';

type OperationType = components['schemas']['OperationType'];
type AmortizationMethod = components['schemas']['AmortizationMethod'];
type InvoiceType = components['schemas']['InvoiceType'];
type Currency = components['schemas']['Currency'];

/** Display names of the currencies an income can be in. */
export const CURRENCY_LABELS: Record<Currency, TranslationKey> = {
  EUR: 'incomes.currency.EUR',
  USD: 'incomes.currency.USD',
};

/** Display names of the stored enum values, as translation keys. The stored value is unchanged. */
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
