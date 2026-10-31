import { compareMoney, formatMoney, isNegative, parseDecimalInput, parsePercentageInput } from './money';

describe('isNegative', () => {
  it('is true for a negative amount', () => {
    expect(isNegative('-40.00')).toBe(true);
    expect(isNegative('-0.05')).toBe(true);
  });

  it('is false for zero, including a negative zero', () => {
    expect(isNegative('0.00')).toBe(false);
    expect(isNegative('-0.00')).toBe(false);
  });

  it('is false for a positive amount', () => {
    expect(isNegative('160.00')).toBe(false);
  });
});

describe('parseDecimalInput', () => {
  it('keeps a valid dot-decimal amount unchanged', () => {
    expect(parseDecimalInput('1234.50')).toBe('1234.50');
  });

  it('accepts a comma as the decimal separator and keeps the digits', () => {
    expect(parseDecimalInput('1234,5')).toBe('1234.5');
  });

  it('trims surrounding whitespace', () => {
    expect(parseDecimalInput(' 0.1 ')).toBe('0.1');
  });

  it('accepts whole numbers', () => {
    expect(parseDecimalInput('250')).toBe('250');
  });

  it('rejects text that is not an amount', () => {
    expect(parseDecimalInput('abc')).toBeUndefined();
  });

  it('rejects more than two fractional digits instead of guessing', () => {
    expect(parseDecimalInput('1.234')).toBeUndefined();
  });

  it('rejects empty and blank input', () => {
    expect(parseDecimalInput('')).toBeUndefined();
    expect(parseDecimalInput('   ')).toBeUndefined();
  });

  it('rejects mixed separators, signs and dangling separators', () => {
    expect(parseDecimalInput('1,2,3')).toBeUndefined();
    expect(parseDecimalInput('1.234,50')).toBeUndefined();
    expect(parseDecimalInput('-5')).toBeUndefined();
    expect(parseDecimalInput('5.')).toBeUndefined();
    expect(parseDecimalInput('.5')).toBeUndefined();
  });
});

describe('parsePercentageInput', () => {
  it('accepts values from 0 to 100', () => {
    expect(parsePercentageInput('0')).toBe('0');
    expect(parsePercentageInput('21')).toBe('21');
    expect(parsePercentageInput('10,5')).toBe('10.5');
    expect(parsePercentageInput('100.00')).toBe('100.00');
  });

  it('rejects values above 100 and invalid text', () => {
    expect(parsePercentageInput('100.01')).toBeUndefined();
    expect(parsePercentageInput('101')).toBeUndefined();
    expect(parsePercentageInput('abc')).toBeUndefined();
    expect(parsePercentageInput('')).toBeUndefined();
  });
});

describe('formatMoney', () => {
  it('shows two fractional digits', () => {
    expect(formatMoney('1234.50')).toBe('1234.50');
    expect(formatMoney('1234.5')).toBe('1234.50');
    expect(formatMoney('1234')).toBe('1234.00');
  });

  it('leaves values that are already to the cent unchanged', () => {
    expect(formatMoney('0.10')).toBe('0.10');
    expect(formatMoney('0.20')).toBe('0.20');
  });

  it('keeps negative amounts and large values exact', () => {
    expect(formatMoney('-171.00')).toBe('-171.00');
    expect(formatMoney('9007199254740993.01')).toBe('9007199254740993.01');
  });

  it('never rounds or truncates extra digits', () => {
    expect(formatMoney('1.005')).toBe('1.005');
  });

  it('returns non-decimal input as is', () => {
    expect(formatMoney('n/a')).toBe('n/a');
  });
});

describe('compareMoney', () => {
  it('orders amounts exactly', () => {
    expect(compareMoney('200.01', '200.00')).toBe(1);
    expect(compareMoney('200', '200.00')).toBe(0);
    expect(compareMoney('199.99', '200')).toBe(-1);
    expect(compareMoney('0.1', '0.10')).toBe(0);
  });

  it('accepts a comma and compares beyond float precision', () => {
    expect(compareMoney('1234,50', '1234.50')).toBe(0);
    expect(compareMoney('9007199254740993.01', '9007199254740993.00')).toBe(1);
  });

  it('is undefined when either side is not a valid amount', () => {
    expect(compareMoney('', '1')).toBeUndefined();
    expect(compareMoney('1', 'abc')).toBeUndefined();
    expect(compareMoney('-1', '1')).toBeUndefined();
    expect(compareMoney('1.234', '1')).toBeUndefined();
  });
});
