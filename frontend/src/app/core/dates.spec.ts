import { formatDate } from './dates';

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
