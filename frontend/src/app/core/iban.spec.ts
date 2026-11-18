import { compactIban, formatIban } from './iban';

describe('formatIban', () => {
  it('groups a 24-character IBAN in six groups of four', () => {
    expect(formatIban('ES9121000418450200051332')).toBe('ES91 2100 0418 4502 0005 1332');
  });

  it('keeps a shorter last group and adds no trailing space', () => {
    expect(formatIban('NO9386011117947')).toBe('NO93 8601 1117 947');
  });

  it('does not double the spaces of an IBAN that is already grouped', () => {
    expect(formatIban('ES91 2100 0418 4502 0005 1332')).toBe('ES91 2100 0418 4502 0005 1332');
  });

  it('returns an empty string for an empty one', () => {
    expect(formatIban('')).toBe('');
  });
});

describe('compactIban', () => {
  it('removes every space and upper-cases', () => {
    expect(compactIban(' es91 2100\t0418 ')).toBe('ES9121000418');
  });
});
