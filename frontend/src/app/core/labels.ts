import type { components } from '../api/schema';

type OperationType = components['schemas']['OperationType'];
type AmortizationMethod = components['schemas']['AmortizationMethod'];

/** "servicios_profesionales" -> "Servicios profesionales". Display only: the stored value is unchanged. */
export function humanize(value: string): string {
  const text = value.replaceAll('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const OPERATION_LABELS: Record<OperationType, string> = {
  taxable: 'Taxable',
  exempt: 'Exempt',
  non_subject: 'Non-subject',
  reverse_charge: 'Reverse charge',
};

export const AMORTIZATION_LABELS: Record<AmortizationMethod, string> = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  full_year: 'Full year',
};

/** What each method does in the year of acquisition; every later year counts a quarter of the annual amount per quarter. */
export const AMORTIZATION_DESCRIPTIONS: Record<AmortizationMethod, string> = {
  monthly: 'Acquisition year: 1/12 of the annual amount per month, from the acquisition month.',
  quarterly: 'Acquisition year: 1/4 of the annual amount per quarter, from the acquisition quarter.',
  full_year: 'Acquisition year: the whole annual amount from the acquisition quarter on. The most generous method.',
};
