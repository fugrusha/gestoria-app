import { formatDate, todayIso } from './dates';

describe('formatDate', () => {
  it('shows an ISO date as DD/MM/YYYY without any time zone shift', () => {
    expect(formatDate('2026-07-03')).toBe('03/07/2026');
    expect(formatDate('2026-01-01')).toBe('01/01/2026');
  });

  it('returns anything else as is', () => {
    expect(formatDate('')).toBe('');
    expect(formatDate('03/07/2026')).toBe('03/07/2026');
  });
});

describe('todayIso', () => {
  it('uses the local calendar date, with the month and day padded', () => {
    expect(todayIso(new Date(2026, 6, 3, 12, 0))).toBe('2026-07-03');
    expect(todayIso(new Date(2026, 0, 1))).toBe('2026-01-01');
  });

  it('keeps the local day late on 31 December and early on 1 January, whatever the offset from UTC', () => {
    // constructed from local fields, so the result is the same in any time zone the suite runs in
    expect(todayIso(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
    expect(todayIso(new Date(2027, 0, 1, 0, 0, 1))).toBe('2027-01-01');
  });

  it('defaults to the current date', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 4, 9, 0, 30));
      expect(todayIso()).toBe('2026-05-09');
    } finally {
      vi.useRealTimers();
    }
  });
});
