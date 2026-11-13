import { Service } from '@angular/core';
import type { components } from '../api/schema';
import { CrudData } from '../core/crud-data';

type ExpenseRead = components['schemas']['ExpenseRead'];
type ExpenseCreate = components['schemas']['ExpenseCreate'];
type AssetFromExpense = components['schemas']['AssetFromExpense'];

/**
 * A gasto as the backend returns it. The generated type marks the defaulted
 * fields optional, but the backend always sends them, so they are required here.
 * Money and percentages are decimal strings.
 */
export type Expense = ExpenseRead & Required<Pick<ExpenseRead, 'iva_rate' | 'deductible_percentage' | 'operation_type' | 'invoice_type'>>;

/**
 * The amortization details sent with a new gasto, which the backend stores as the gasto's asset.
 * The amount is a decimal string.
 */
export type ExpenseAssetInput = Omit<AssetFromExpense, 'annual_amortization_amount'> & {
  annual_amortization_amount: string;
};

/**
 * What the app sends to create a gasto. The generated type allows `number | string`
 * for money; the app only ever sends strings, so that is all this accepts (design D5).
 * `iva_rate`, `deductible_percentage`, `operation_type` and `invoice_type` may be left out for the
 * backend's defaults.
 */
export type ExpenseInput = Omit<ExpenseCreate, 'base_amount' | 'iva_rate' | 'deductible_percentage' | 'asset'> & {
  base_amount: string;
  iva_rate?: string;
  deductible_percentage?: string;
  /** Only when creating: the asset to create together with the gasto. */
  asset?: ExpenseAssetInput | null;
};

/** An edit never carries asset details: a gasto's asset is created with it or managed from bienes. */
export type ExpenseChanges = Partial<Omit<ExpenseInput, 'asset'>>;

/** Gastos of one legal entity; the CRUD plumbing is shared with the other ledgers. */
@Service()
export class ExpensesData extends CrudData<Expense, ExpenseInput, ExpenseChanges> {
  protected readonly path = 'expenses';
}
