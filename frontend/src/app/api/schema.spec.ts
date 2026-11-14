import { amortizationMethodValues, expenseCategoryValues, incomeCategoryValues, operationTypeValues } from './schema';

describe('generated API schema', () => {
  it('exposes the 32 gasto accounts as an iterable runtime list', () => {
    expect(Array.isArray(expenseCategoryValues)).toBe(true);
    expect(expenseCategoryValues).toHaveLength(32);
    expect([...expenseCategoryValues]).toContain('600');
    expect([...expenseCategoryValues]).toContain('6294');
    expect([...expenseCategoryValues]).toContain('682');
    expect([...expenseCategoryValues]).not.toContain('alquiler');
  });

  it('exposes the 9 ingreso accounts as an iterable runtime list', () => {
    expect([...incomeCategoryValues]).toEqual(['700', '705', '7098', '7099', '740', '746', '747', '752', '769']);
  });

  it('exposes the operation types as an iterable runtime list', () => {
    expect([...operationTypeValues]).toEqual(['taxable', 'exempt', 'non_subject', 'reverse_charge']);
  });

  it('exposes the amortization methods as an iterable runtime list', () => {
    expect([...amortizationMethodValues]).toEqual(['monthly', 'quarterly', 'full_year']);
  });
});
