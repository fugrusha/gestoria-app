import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18n } from './i18n';
import { MoneyPipe } from './money.pipe';

@Component({
  imports: [MoneyPipe],
  template: `
    <span class="a">{{ '1234.5' | money }}</span>
    <span class="b">{{ '0.10' | money }}</span>
    <span class="c">{{ '0.20' | money }}</span>
    <span class="d">{{ '1618.51' | money: true }}</span>
  `,
})
class Host {}

describe('MoneyPipe', () => {
  beforeEach(() => localStorage.clear());

  it('renders amounts with two decimals in Spanish and leaves cent values unchanged', async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const text = (cls: string) => (fixture.nativeElement as HTMLElement).querySelector(`.${cls}`)?.textContent;
    expect(text('a')).toBe('1.234,50');
    expect(text('b')).toBe('0,10');
    expect(text('c')).toBe('0,20');
    expect(text('d')).toBe('1.618,51\u00a0€');
  });

  it('follows a language change', async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    TestBed.inject(I18n).use('en');
    await fixture.whenStable();

    const text = (cls: string) => (fixture.nativeElement as HTMLElement).querySelector(`.${cls}`)?.textContent;
    expect(text('a')).toBe('1,234.50');
    expect(text('d')).toBe('€1,618.51');
  });
});
