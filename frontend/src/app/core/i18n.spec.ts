import { TestBed } from '@angular/core/testing';
import { EN } from './i18n-en';
import { ES } from './i18n-es';
import { I18n } from './i18n';
import { LOCALE_KEY } from './storage-keys';

describe('I18n', () => {
  beforeEach(() => localStorage.clear());

  it('defaults to Spanish and sets the document language', () => {
    const i18n = TestBed.inject(I18n);
    TestBed.tick();
    expect(i18n.locale()).toBe('es');
    expect(i18n.t('nav.expenses')).toBe('Gastos');
    expect(document.documentElement.lang).toBe('es');
  });

  it('switches language, remembers the choice and updates the document language', () => {
    const i18n = TestBed.inject(I18n);
    i18n.use('en');
    TestBed.tick();
    expect(i18n.t('nav.expenses')).toBe('Expenses');
    expect(localStorage.getItem(LOCALE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('starts in the remembered language and ignores an unknown one', () => {
    localStorage.setItem(LOCALE_KEY, 'en');
    expect(TestBed.inject(I18n).locale()).toBe('en');

    TestBed.resetTestingModule();
    localStorage.setItem(LOCALE_KEY, 'fr');
    expect(TestBed.inject(I18n).locale()).toBe('es');
  });

  it('fills placeholders and picks plural forms by count', () => {
    const i18n = TestBed.inject(I18n);
    const params = { singular: 'gasto', plural: 'gastos' };
    expect(i18n.t('ledger.add', params)).toBe('Añadir gasto');
    expect(i18n.t('ledger.count', { ...params, count: 1 })).toBe('1 gasto');
    expect(i18n.t('ledger.count', { ...params, count: 7 })).toBe('7 gastos');
    expect(i18n.t('ledger.count', { ...params, count: 0 })).toBe('0 gastos');
  });

  it('returns an unknown key as is', () => {
    expect(TestBed.inject(I18n).t('no.such.key')).toBe('no.such.key');
  });

  it('has the same keys and placeholders in both catalogues', () => {
    const placeholders = (text: string) => [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((match) => match[1]).sort();
    expect(Object.keys(EN).sort()).toEqual(Object.keys(ES).sort());
    for (const key of Object.keys(ES) as (keyof typeof ES)[]) {
      expect(placeholders(EN[key]), key).toEqual(placeholders(ES[key]));
    }
  });

  it('leaves a placeholder in place when its value is not given', () => {
    expect(TestBed.inject(I18n).t('ledger.add', {})).toBe('Añadir {{singular}}');
  });

  it('uses the other form for a count that has no form of its own', () => {
    const i18n = TestBed.inject(I18n);
    i18n.use('en');
    const params = { singular: 'expense', plural: 'expenses' };
    expect(i18n.t('ledger.count', { ...params, count: 1 })).toBe('1 expense');
    expect(i18n.t('ledger.count', { ...params, count: 2 })).toBe('2 expenses');
  });

  it('reads and writes the language safely when storage is blocked', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);

    const i18n = TestBed.inject(I18n);
    expect(i18n.locale()).toBe('es');
    expect(() => i18n.use('en')).not.toThrow();
    expect(i18n.locale()).toBe('en');
    vi.restoreAllMocks();
  });

  it('exposes `t` unbound, so it can be passed to helpers', () => {
    const { t } = TestBed.inject(I18n);
    expect(t('nav.expenses')).toBe('Gastos');
  });
});
