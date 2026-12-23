import { Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from '../api/schema';
import { CrudData } from '../core/crud-data';

type IncomeRead = components['schemas']['IncomeRead'];
type IncomeCreate = components['schemas']['IncomeCreate'];
type NextInvoiceNumber = components['schemas']['NextInvoiceNumber'];

/**
 * An income as the backend returns it. The generated type marks the defaulted
 * fields optional, but the backend always sends them, so they are required here.
 * Money and percentages are decimal strings.
 */
export type Income = IncomeRead & Required<Pick<IncomeRead, 'iva_rate' | 'irpf_withholding_rate' | 'operation_type' | 'category'>>;

/**
 * What the app sends to create an income. The generated type allows `number | string`
 * for money; the app only ever sends strings, so that is all this accepts.
 * `iva_rate`, `irpf_withholding_rate`, `operation_type` and `category` may be left out for the
 * backend's defaults (the dialog always sends the category, which starts at 705).
 */
export type IncomeInput = Omit<
  IncomeCreate,
  'base_amount' | 'iva_rate' | 'irpf_withholding_rate' | 'original_amount' | 'exchange_rate'
> & {
  /** Euros; sent for a euro income only. A foreign-currency income sends its original amount and rate instead and the backend derives this. */
  base_amount?: string;
  iva_rate?: string;
  irpf_withholding_rate?: string;
  /** The amount in the invoice currency, a decimal string; sent with a foreign currency only. */
  original_amount?: string;
  /** Units of the currency per 1 EUR, a decimal string with up to eight decimals. */
  exchange_rate?: string;
};

export type IncomeChanges = Partial<IncomeInput>;

/** Incomes of one legal entity; the CRUD plumbing is shared with the other ledgers. */
@Service()
export class IncomesData extends CrudData<Income, IncomeInput, IncomeChanges> {
  protected readonly path = 'incomes';

  /**
   * The invoice number the backend suggests for an issue date's year: YY plus the highest YYNNNN
   * of that year plus one; rectificativas have their own series with an R in front. Only a suggestion; the user may type
   * any number.
   */
  async nextNumber(entityId: string, issueDate: string, rectifying = false): Promise<string> {
    const params = { issue_date: issueDate, ...(rectifying && { rectifying: true }) };
    const next = await firstValueFrom(this.http.get<NextInvoiceNumber>(`${this.url(entityId)}/next-number`, { params }));
    return next.invoice_number;
  }

  /** The income's PDF invoice, rendered by the backend from the saved income. Sent through the interceptor, so the token goes along. */
  pdf(entityId: string, incomeId: string): Promise<Blob> {
    return firstValueFrom(this.http.get(`${this.url(entityId)}/${incomeId}/pdf`, { responseType: 'blob' }));
  }

  /** Stamp the income as issued. The first stamp stays on a repeat and nothing clears it. */
  issue(entityId: string, incomeId: string): Promise<Income> {
    return firstValueFrom(this.http.post<Income>(`${this.url(entityId)}/${incomeId}/issue`, null));
  }
}
