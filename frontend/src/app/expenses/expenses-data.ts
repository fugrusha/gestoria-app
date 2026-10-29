import { Service } from '@angular/core';
import type { components } from '../api/schema';
import { CrudData } from '../core/crud-data';

type ExpenseRead = components['schemas']['ExpenseRead'];
type ExpenseCreate = components['schemas']['ExpenseCreate'];

/**
 * A gasto as the backend returns it. The generated type marks the defaulted
 * fields optional, but the backend always sends them, so they are required here.
 * Money and percentages are decimal strings.
 */
export type Expense = ExpenseRead & Required<Pick<ExpenseRead, 'iva_rate' | 'deductible_percentage' | 'operation_type'>>;

/**
 * What the app sends to create a gasto. The generated type allows `number | string`
 * for money; the app only ever sends strings, so that is all this accepts (design D5).
 * `iva_rate`, `deductible_percentage` and `operation_type` may be left out for the
 * backend's defaults.
 */
export type ExpenseInput = Omit<ExpenseCreate, 'base_amount' | 'iva_rate' | 'deductible_percentage'> & {
  base_amount: string;
  iva_rate?: string;
  deductible_percentage?: string;
};

export type ExpenseChanges = Partial<ExpenseInput>;

/** Gastos of one legal entity; the CRUD plumbing is shared with the other ledgers. */
@Service()
export class ExpensesData extends CrudData<Expense, ExpenseInput, ExpenseChanges> {
  protected readonly path = 'expenses';
}
