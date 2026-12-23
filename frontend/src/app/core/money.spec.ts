import {
  compareMoney,
  formatAeat,
  formatMoney,
  formatPercent,
  isNegative,
  parseDecimalInput,
  parsePercentageInput,
  parseRateInput,
} from './money';

describe('parseRateInput', () => {
  it('accepts a dot or a comma and keeps the digits as typed', () => {
    expect(parseRateInput('1.0840')).toBe('1.0840');
    expect(parseRateInput('1,0840')).toBe('1.0840');
    expect(parseRateInput('1,1')).toBe('1.1');
    expect(parseRateInput(' 2 ')).toBe('2');
  });

  it('accepts up to eight decimals', () => {
    expect(parseRateInput('1.08475')).toBe('1.08475');
    expect(parseRateInput('1.08400001')).toBe('1.08400001');
    expect(parseRateInput('0,00000001')).toBe('0.00000001');
  });

  it('rejects nine decimals instead of rounding them', () => {
    expect(parseRateInput('1.084000001')).toBeUndefined();
  });

  it('rejects zero, a negative rate and text', () => {
    expect(parseRateInput('0')).toBeUndefined();
    expect(parseRateInput('0.0000')).toBeUndefined();
    expect(parseRateInput('-1')).toBeUndefined();
    expect(parseRateInput('abc')).toBeUndefined();
    expect(parseRateInput('')).toBeUndefined();
    expect(parseRateInput('1.')).toBeUndefined();
    expect(parseRateInput('1.2.3')).toBeUndefined();
  });

  it('does not change the amount parser, which still stops at two decimals', () => {
    expect(parseDecimalInput('1.0840')).toBeUndefined();
  });
});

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
  it('shows two fractional digits with a decimal comma in Spanish', () => {
    expect(formatMoney('234.50')).toBe('234,50');
    expect(formatMoney('234.5')).toBe('234,50');
    expect(formatMoney('234')).toBe('234,00');
  });

  it('groups thousands, four-digit amounts included, in both languages', () => {
    expect(formatMoney('1234.5', 'es')).toBe('1.234,50');
    expect(formatMoney('1234.5', 'en')).toBe('1,234.50');
    expect(formatMoney('1234567.89', 'es')).toBe('1.234.567,89');
  });

  it('adds the euro sign where each language puts it', () => {
    expect(formatMoney('1618.51', 'es', true)).toBe('1.618,51\u00a0€');
    expect(formatMoney('1618.51', 'en', true)).toBe('€1,618.51');
  });

  it('leaves values that are already to the cent unchanged', () => {
    expect(formatMoney('0.10')).toBe('0,10');
    expect(formatMoney('0.20', 'en')).toBe('0.20');
  });

  it('writes a true minus sign, and none for a negative zero', () => {
    expect(formatMoney('-171.00')).toBe('\u2212171,00');
    expect(formatMoney('-171.00', 'en', true)).toBe('\u2212€171.00');
    expect(formatMoney('-0.00')).toBe('0,00');
  });

  it('keeps large values exact', () => {
    expect(formatMoney('9007199254740993.01', 'en')).toBe('9,007,199,254,740,993.01');
  });

  it('never rounds or truncates extra digits', () => {
    expect(formatMoney('1.005')).toBe('1,005');
  });

  it('returns non-decimal input as is', () => {
    expect(formatMoney('n/a')).toBe('n/a');
  });
});

describe('formatAeat', () => {
  it('writes the amount as the Sede Electrónica takes it: no grouping, decimal comma', () => {
    expect(formatAeat('1618.51')).toBe('1618,51');
    expect(formatAeat('1618.5')).toBe('1618,50');
    expect(formatAeat('-40.00')).toBe('-40,00');
    expect(formatAeat('-0.00')).toBe('0,00');
  });
});

describe('formatPercent', () => {
  it('drops trailing zeros and spaces the sign in Spanish only', () => {
    expect(formatPercent('21.00')).toBe('21\u00a0%');
    expect(formatPercent('10.5', 'es')).toBe('10,5\u00a0%');
    expect(formatPercent('21', 'en')).toBe('21%');
    expect(formatPercent('10.50', 'en')).toBe('10.5%');
    expect(formatPercent('0')).toBe('0\u00a0%');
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

  it('orders negative amounts, as a rectificativa has them', () => {
    expect(compareMoney('-1000.00', '-1.00')).toBe(-1);
    expect(compareMoney('-0.01', '0')).toBe(-1);
    expect(compareMoney('-0.00', '0')).toBe(0);
  });

  it('is undefined when either side is not a valid amount', () => {
    expect(compareMoney('', '1')).toBeUndefined();
    expect(compareMoney('1', 'abc')).toBeUndefined();
    expect(compareMoney('--1', '1')).toBeUndefined();
    expect(compareMoney('1.234', '1')).toBeUndefined();
  });
});
