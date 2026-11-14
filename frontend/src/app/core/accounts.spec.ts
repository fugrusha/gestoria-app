import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { expenseCategoryValues, incomeCategoryValues } from '../api/schema';
import {
  AMORTIZATION_CATEGORIES,
  AccountCode,
  AccountGroup,
  AccountLabelPipe,
  accountLabel,
  groupAccounts,
} from './accounts';
import { EN } from './i18n-en';
import { ES } from './i18n-es';
import { I18n } from './i18n';
import { LOCALE_KEY } from './storage-keys';

@Component({
  imports: [AccountLabelPipe],
  template: `<p class="account">{{ code() | accountLabel }}</p>
    <p class="group">{{ '62' | accountLabel }}</p>
    <p class="none">{{ none() | accountLabel }}</p>`,
})
class Host {
  readonly code = signal<AccountCode>('623');
  readonly none = signal<AccountCode | null>(null);
}

describe('accounts', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
  });

  describe('groupAccounts', () => {
    it('puts each account under the first two digits of its code', () => {
      const groups = groupAccounts(expenseCategoryValues);
      const groupOf = (code: string) => groups.find((g) => (g.accounts as readonly string[]).includes(code))?.group;

      expect(groupOf('6291')).toBe('62');
      expect(groupOf('6231')).toBe('62');
      expect(groupOf('6421')).toBe('64');
      expect(groupOf('682')).toBe('68');
      expect(groupOf('7098')).toBeUndefined();
      expect(groupAccounts(incomeCategoryValues).find((g) => g.accounts.includes('7098'))?.group).toBe('70');
    });

    it('gives the headings of the gasto accounts in code order, and those of the ingreso accounts', () => {
      expect(groupAccounts(expenseCategoryValues).map((g) => g.group)).toEqual(['60', '62', '63', '64', '66', '68']);
      expect(groupAccounts(incomeCategoryValues).map((g) => g.group)).toEqual(['70', '74', '75', '76']);
    });

    it('keeps the order it was given and loses no account', () => {
      const flattened = groupAccounts(expenseCategoryValues).flatMap((g) => g.accounts);

      expect(flattened).toEqual([...expenseCategoryValues]);
      expect(groupAccounts(expenseCategoryValues)[1].accounts.slice(0, 6)).toEqual(['621', '622', '623', '6231', '624', '625']);
    });
  });

  it('treats exactly the accounts of group 68 as amortization accounts', () => {
    const group68 = expenseCategoryValues.filter((code) => code.startsWith('68'));

    expect([...AMORTIZATION_CATEGORIES].sort()).toEqual([...group68].sort());
    expect([...AMORTIZATION_CATEGORIES].sort()).toEqual(['680', '681', '682']);
  });

  it('has a Spanish and an English name for every account and heading', () => {
    const codes: string[] = [...expenseCategoryValues, ...incomeCategoryValues];
    const headings = [...groupAccounts(expenseCategoryValues), ...groupAccounts(incomeCategoryValues)].map((g) => g.group);

    for (const catalogue of [ES, EN] as Record<string, string>[]) {
      for (const code of codes) expect(catalogue[`category.${code}`], code).toBeTruthy();
      for (const group of headings) expect(catalogue[`category.group.${group}`], group).toBeTruthy();
    }
    expect(Object.keys(ES).filter((key) => key.startsWith('category.'))).toHaveLength(codes.length + headings.length);
  });

  describe('labels', () => {
    it('composes the code and the name in the current language', () => {
      const i18n = TestBed.inject(I18n);

      expect(accountLabel(i18n.t, '6294')).toBe('6294. IT equipment');
      expect(accountLabel(i18n.t, '62' as AccountGroup)).toBe('62. External services');
      i18n.use('es');
      expect(accountLabel(i18n.t, '623')).toBe('623. Servicios de profesionales independientes');
      expect(accountLabel(i18n.t, '62' as AccountGroup)).toBe('62. Servicios exteriores');
    });

    it('is a pipe that follows the language and renders nothing without a value', async () => {
      await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
      const fixture = TestBed.createComponent(Host);
      await fixture.whenStable();
      const text = (cls: string) => (fixture.nativeElement as HTMLElement).querySelector(`.${cls}`)!.textContent;

      expect(text('account')).toBe('623. Independent professional services');
      expect(text('group')).toBe('62. External services');
      expect(text('none')).toBe('');

      TestBed.inject(I18n).use('es');
      fixture.detectChanges();
      expect(text('account')).toBe('623. Servicios de profesionales independientes');
    });
  });
});
