import { defaultPeriod, yearOptions } from './period';

describe('defaultPeriod', () => {
  it.each([
    ['1 January', new Date(2026, 0, 1), 1],
    ['31 March', new Date(2026, 2, 31), 1],
    ['1 April', new Date(2026, 3, 1), 2],
    ['30 June', new Date(2026, 5, 30), 2],
    ['1 July', new Date(2026, 6, 1), 3],
    ['30 September', new Date(2026, 8, 30), 3],
    ['1 October', new Date(2026, 9, 1), 4],
    ['31 December', new Date(2026, 11, 31), 4],
  ])('puts %s in Q%i of its year', (_label, date, quarter) => {
    expect(defaultPeriod(date)).toEqual({ year: 2026, quarter });
  });
});

describe('yearOptions', () => {
  it('lists the current year first, then earlier years', () => {
    expect(yearOptions(new Date(2026, 5, 1), 3)).toEqual([2026, 2025, 2024, 2023]);
  });
});
