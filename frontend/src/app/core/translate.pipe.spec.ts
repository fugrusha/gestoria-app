import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18n } from './i18n';
import { TranslatePipe } from './translate.pipe';

@Component({
  imports: [TranslatePipe],
  template: `
    <p class="plain">{{ 'nav.expenses' | t }}</p>
    <p class="params">{{ 'ledger.count' | t: { count: 3, singular: 'gasto', plural: 'gastos' } }}</p>
    <p class="absent">{{ missing() | t }}</p>
    <p class="dynamic">{{ key() | t }}</p>
  `,
})
class Host {
  readonly missing = signal<string | undefined>(undefined);
  readonly key = signal('nav.incomes');
}

describe('TranslatePipe', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<Host>>;
  const text = (cls: string) => (fixture.nativeElement as HTMLElement).querySelector(`.${cls}`)!.textContent;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  });

  it('translates a key, filling placeholders and plural forms', () => {
    expect(text('plain')).toBe('Gastos');
    expect(text('params')).toBe('3 gastos');
  });

  it('renders nothing for an absent key, such as a validation error without a message', () => {
    expect(text('absent')).toBe('');
  });

  it('follows the language, including for keys that change', async () => {
    TestBed.inject(I18n).use('en');
    fixture.componentInstance.key.set('nav.assets');
    await fixture.whenStable();

    expect(text('plain')).toBe('Expenses');
    expect(text('dynamic')).toBe('Investment assets');
  });
});
