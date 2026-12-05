import { HttpErrorResponse } from '@angular/common/http';
import type { components } from '../api/schema';
import { expensePdfErrorCodeValues } from '../api/schema';
import type { Locale, Translate } from '../core/i18n';
import { ES } from '../core/i18n-es';
import { formatMoney } from '../core/money';

export type DraftFieldMark = components['schemas']['DraftFieldMark'];
export type DraftFieldState = components['schemas']['DraftFieldState'];
export type DraftWarning = components['schemas']['DraftWarning'];
export type DraftWarningCode = components['schemas']['DraftWarningCode'];
export type ExpensePdfErrorCode = components['schemas']['ExpensePdfErrorCode'];

/** What the form keeps of a field's mark: the state, the reason code if any, and the backend's English text as a fallback. */
export interface FieldMark {
  state: DraftFieldState;
  code?: DraftWarningCode;
  message?: string;
  /** The total and currency of the warning behind the code, when the draft gave one (for the wording with the total). */
  total?: string | null;
  currency?: string | null;
}

/** Draft field name -> the form model's key. `contact_id` has no field of its own (the form keeps the link). */
export const DRAFT_FIELDS = {
  category: 'category',
  provider_name: 'providerName',
  provider_tax_id: 'providerTaxId',
  provider_country: 'providerCountry',
  invoice_number: 'invoiceNumber',
  invoice_type: 'invoiceType',
  description: 'description',
  expense_date: 'expenseDate',
  currency: 'currency',
  original_amount: 'originalAmount',
  base_amount: 'baseAmount',
  iva_rate: 'ivaRate',
  operation_type: 'operationType',
  deductible_percentage: 'deductiblePercentage',
} as const;

export type DraftField = keyof typeof DRAFT_FIELDS;
export type DraftFormKey = (typeof DRAFT_FIELDS)[DraftField];

/** Provider names shown in the notice; names of companies are not translated. Other recognizers are named generically. */
export const RECOGNIZER_NAMES: Readonly<Record<string, string>> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  apple: 'Apple',
  digi: 'Digi',
  expreshub: 'ExpresHub',
  ucbi: 'UCBI',
  sanitas: 'Sanitas',
  tgss: 'TGSS',
};

/**
 * The total a warning carries, for the language: the digits of the backend's string grouped by `formatMoney` (never
 * through `Number`), with the euro sign for EUR and the ISO code after the figure for any other currency (as the gasto
 * form names USD). `undefined` when the warning has no total.
 */
export function warningAmount(locale: Locale, warning: { total?: string | null; currency?: string | null }): string | undefined {
  const { total, currency } = warning;
  if (total == null || total === '') {
    return undefined;
  }
  return currency == null || currency === 'EUR'
    ? formatMoney(total, locale, true)
    : `${formatMoney(total, locale)} ${currency}`;
}

/**
 * The wording of a warning code in the current language; the backend's `message` only for a code this app does not know.
 * With an `amount` (see `warningAmount`) a code that has a wording with the total uses it, else the plain one.
 */
export function warningText(t: Translate, code: string, fallback?: string, amount?: string): string {
  const key = `import.warning.${code}`;
  if (!(key in ES)) {
    return fallback ?? code;
  }
  const withTotal = `import.warningTotal.${code}`;
  return amount !== undefined && withTotal in ES ? t(withTotal, { total: amount }) : t(key);
}

/**
 * Why an import was refused, from a 413 or 422 body of the typed shape; `undefined` for anything else. Any 413 is
 * `too_large` whatever its body (a reverse proxy answers with its own page), since resending the file cannot help.
 */
export function rejection(error: unknown): { code: string; message: string } | undefined {
  if (!(error instanceof HttpErrorResponse) || (error.status !== 413 && error.status !== 422)) {
    return undefined;
  }
  if (error.status === 413) {
    const typed = typedDetail(error);
    return typed?.code === 'too_large' ? typed : { code: 'too_large', message: typed?.message ?? '' };
  }
  return typedDetail(error);
}

function typedDetail(error: HttpErrorResponse): { code: string; message: string } | undefined {
  const detail: unknown = (error.error as { detail?: unknown } | null)?.detail;
  if (typeof detail !== 'object' || detail === null || Array.isArray(detail)) {
    return undefined;
  }
  const { code, message } = detail as { code?: unknown; message?: unknown };
  return typeof code === 'string' ? { code, message: typeof message === 'string' ? message : '' } : undefined;
}

export function isKnownErrorCode(code: string): code is ExpensePdfErrorCode {
  return (expensePdfErrorCodeValues as readonly string[]).includes(code);
}
