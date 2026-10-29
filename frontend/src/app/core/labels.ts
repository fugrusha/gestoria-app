import type { components } from '../api/schema';

type OperationType = components['schemas']['OperationType'];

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
