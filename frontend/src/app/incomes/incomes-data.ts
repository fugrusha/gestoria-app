import { Service } from '@angular/core';
import type { components } from '../api/schema';
import { CrudData } from '../core/crud-data';

type IncomeRead = components['schemas']['IncomeRead'];
type IncomeCreate = components['schemas']['IncomeCreate'];

/**
 * An income as the backend returns it. The generated type marks the defaulted
 * fields optional, but the backend always sends them, so they are required here.
 * Money and percentages are decimal strings.
 */
export type Income = IncomeRead & Required<Pick<IncomeRead, 'iva_rate' | 'irpf_withholding_rate' | 'operation_type'>>;

/**
 * What the app sends to create an income. The generated type allows `number | string`
 * for money; the app only ever sends strings, so that is all this accepts.
 * `iva_rate`, `irpf_withholding_rate` and `operation_type` may be left out for the
 * backend's defaults.
 */
export type IncomeInput = Omit<IncomeCreate, 'base_amount' | 'iva_rate' | 'irpf_withholding_rate'> & {
  base_amount: string;
  iva_rate?: string;
  irpf_withholding_rate?: string;
};

export type IncomeChanges = Partial<IncomeInput>;

/** Incomes of one legal entity; the CRUD plumbing is shared with the other ledgers. */
@Service()
export class IncomesData extends CrudData<Income, IncomeInput, IncomeChanges> {
  protected readonly path = 'incomes';
}
