import { amortizationMethodValues, expenseCategoryValues, operationTypeValues } from './schema';

describe('generated API schema', () => {
  it('exposes the expense categories as an iterable runtime list', () => {
    expect(Array.isArray(expenseCategoryValues)).toBe(true);
    expect([...expenseCategoryValues]).toContain('alquiler');
    expect([...expenseCategoryValues]).toContain('otros_gastos');
  });

  it('exposes the operation types as an iterable runtime list', () => {
    expect([...operationTypeValues]).toEqual(['taxable', 'exempt', 'non_subject', 'reverse_charge']);
  });

  it('exposes the amortization methods as an iterable runtime list', () => {
    expect([...amortizationMethodValues]).toEqual(['monthly', 'quarterly', 'full_year']);
  });
});
