import { Pipe, PipeTransform, inject } from '@angular/core';
import type { components } from '../api/schema';
import { I18n, Translate, TranslationKey } from './i18n';

type ExpenseCategory = components['schemas']['ExpenseCategory'];
type IncomeCategory = components['schemas']['IncomeCategory'];

/** A ContaSimple account number as the backend stores and sends it: `"623"`, `"7098"`. */
export type AccountCode = ExpenseCategory | IncomeCategory;

type FirstTwoDigits<Code extends string> = Code extends `${infer A}${infer B}${string}` ? `${A}${B}` : never;

/** The two-digit heading an account sits under (`6291` is in `62`, `7098` in `70`). */
export type AccountGroup = FirstTwoDigits<AccountCode>;

/**
 * The translation keys are typed from the generated account list, so an account added to the backend without a
 * name in both catalogues fails the build instead of showing a raw key.
 */
export const accountKey = (code: AccountCode): TranslationKey => `category.${code}`;
export const accountGroupKey = (group: AccountGroup): TranslationKey => `category.group.${group}`;

const isGroup = (value: string): value is AccountGroup => value.length === 2;

/** `623. Servicios de profesionales independientes`, or for a heading `62. Servicios exteriores`. */
export function accountLabel(t: Translate, value: AccountCode | AccountGroup): string {
  const key = isGroup(value) ? accountGroupKey(value) : accountKey(value);
  return `${value}. ${t(key)}`;
}

export interface AccountGroupOptions<Code extends AccountCode> {
  readonly group: AccountGroup;
  readonly accounts: readonly Code[];
}

/**
 * The accounts grouped under their headings, in the order given (the generated lists follow ContaSimple's, so
 * `6231` comes after `623`). The heading is read from the code, so a new account lands in its group by itself.
 */
export function groupAccounts<Code extends AccountCode>(codes: readonly Code[]): AccountGroupOptions<Code>[] {
  const groups = new Map<AccountGroup, Code[]>();
  for (const code of codes) {
    const group = code.slice(0, 2) as AccountGroup;
    groups.set(group, [...(groups.get(group) ?? []), code]);
  }
  return [...groups].map(([group, accounts]) => ({ group, accounts }));
}

/**
 * Depreciation is already deducted through the assets in Modelo 130, so a gasto in one of these accounts cannot
 * also be an asset's purchase. Mirrors the backend's `AMORTIZATION_CATEGORIES`; typed so a code the backend drops
 * fails the build.
 */
export const AMORTIZATION_CATEGORIES: ReadonlySet<ExpenseCategory> = new Set<ExpenseCategory>(['680', '681', '682']);

/** `{{ code | accountLabel }}` for an account or a two-digit heading. Impure like `t`, so it follows the language. */
@Pipe({ name: 'accountLabel', pure: false })
export class AccountLabelPipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(value: AccountCode | AccountGroup | null | undefined): string {
    return value ? accountLabel(this.i18n.t, value) : '';
  }
}
