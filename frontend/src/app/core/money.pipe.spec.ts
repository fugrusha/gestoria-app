import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MoneyPipe } from './money.pipe';

@Component({
  imports: [MoneyPipe],
  template: `
    <span class="a">{{ '1234.5' | money }}</span>
    <span class="b">{{ '0.10' | money }}</span>
    <span class="c">{{ '0.20' | money }}</span>
  `,
})
class Host {}

describe('MoneyPipe', () => {
  it('renders amounts with two decimals and leaves cent values unchanged', async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const text = (cls: string) => (fixture.nativeElement as HTMLElement).querySelector(`.${cls}`)?.textContent;
    expect(text('a')).toBe('1234.50');
    expect(text('b')).toBe('0.10');
    expect(text('c')).toBe('0.20');
  });
});
