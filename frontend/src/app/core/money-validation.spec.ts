import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { validateMoney, validateNotAbove, validatePositiveMoney } from './money-validation';

/** A cost field and an amortization field that must not exceed it. */
function setup(cost = '', amortization = '') {
  const model = signal({ cost, amortization });
  const asset = TestBed.runInInjectionContext(() =>
    form(model, (path) => {
      validateMoney(path.cost);
      validatePositiveMoney(path.cost, 'cost above zero');
      validateMoney(path.amortization);
      validateNotAbove(path.amortization, path.cost, 'amortization above cost');
    }),
  );
  const messages = (field: 'cost' | 'amortization') => asset[field]().errors().map((error) => error.message);
  return { model, messages };
}

describe('validatePositiveMoney', () => {
  it.each(['0', '0.00', '0,00'])('rejects %s', (cost) => {
    expect(setup(cost).messages('cost')).toEqual(['cost above zero']);
  });

  it.each(['0.01', '1200', '1200,50'])('accepts %s', (cost) => {
    expect(setup(cost).messages('cost')).toEqual([]);
  });

  it('leaves empty and malformed text to the other rules', () => {
    expect(setup('').messages('cost')).toEqual([]);
    expect(setup('abc').messages('cost')).toEqual(['Enter an amount like 1234.50']);
  });
});

describe('validateNotAbove', () => {
  it('rejects an amount above the limit, by a single cent', () => {
    expect(setup('200.00', '200.01').messages('amortization')).toEqual(['amortization above cost']);
  });

  it('accepts an amount equal to or below the limit, including zero', () => {
    expect(setup('200.00', '200').messages('amortization')).toEqual([]);
    expect(setup('200.00', '0').messages('amortization')).toEqual([]);
    expect(setup('200,00', '150,5').messages('amortization')).toEqual([]);
  });

  it('is silent while either field is empty or malformed', () => {
    expect(setup('', '50').messages('amortization')).toEqual([]);
    expect(setup('200', '').messages('amortization')).toEqual([]);
    expect(setup('abc', '50').messages('amortization')).toEqual([]);
  });

  it('re-evaluates when the limit changes', () => {
    const { model, messages } = setup('500.00', '300.00');
    expect(messages('amortization')).toEqual([]);

    model.update((value) => ({ ...value, cost: '250.00' }));

    expect(messages('amortization')).toEqual(['amortization above cost']);
  });
});
