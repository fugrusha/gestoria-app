import { COUNTRY_CODES, EU_VAT_PREFIX, countryName, countryOptions, vatPrefix } from './countries';

// Spelled out on purpose: the backend's tests (tests/test_eu.py) check the same table.
const EXPECTED_PREFIXES: Record<string, string> = {
  AT: 'AT', BE: 'BE', BG: 'BG', CY: 'CY', CZ: 'CZ', DE: 'DE', DK: 'DK',
  EE: 'EE', ES: 'ES', FI: 'FI', FR: 'FR', GR: 'EL', HR: 'HR', HU: 'HU',
  IE: 'IE', IT: 'IT', LT: 'LT', LU: 'LU', LV: 'LV', MT: 'MT', NL: 'NL',
  PL: 'PL', PT: 'PT', RO: 'RO', SE: 'SE', SI: 'SI', SK: 'SK',
}; // prettier-ignore

describe('countries', () => {
  it('lists the 27 EU member states with their VAT prefixes, Greece as EL', () => {
    expect(EU_VAT_PREFIX).toEqual(EXPECTED_PREFIXES);
    expect(Object.keys(EU_VAT_PREFIX).length).toBe(27);
  });

  it('has each ISO code once, as two upper-case letters, and every EU member among them', () => {
    expect(new Set(COUNTRY_CODES).size).toBe(COUNTRY_CODES.length);
    expect(COUNTRY_CODES.length).toBe(249);
    expect(COUNTRY_CODES.every((code) => /^[A-Z]{2}$/.test(code))).toBe(true);
    for (const code of Object.keys(EXPECTED_PREFIXES)) {
      expect(COUNTRY_CODES, code).toContain(code);
    }
  });

  it('names a country in the language asked for', () => {
    expect(countryName('DE', 'es')).toBe('Alemania');
    expect(countryName('DE', 'en')).toBe('Germany');
    expect(countryName('GR', 'es')).toBe('Grecia');
  });

  it('returns an unknown or malformed code as is', () => {
    expect(countryName('ZZ', 'en')).toBe('ZZ');
    expect(countryName('x', 'en')).toBe('x');
    expect(countryName('', 'es')).toBe('');
  });

  it('puts the EU members first, then the rest, each sorted by name', () => {
    const options = countryOptions('en');
    const euCount = options.filter((option) => option.eu).length;
    expect(euCount).toBe(27);
    expect(options.slice(0, 27).every((option) => option.eu)).toBe(true);
    expect(options.slice(27).some((option) => option.eu)).toBe(false);
    const names = (list: typeof options) => list.map((option) => option.name);
    expect(names(options.slice(0, 27))).toEqual([...names(options.slice(0, 27))].sort((a, b) => a.localeCompare(b, 'en-GB')));
    // locale-aware: "Åland Islands" sorts with the As, between Afghanistan and Albania
    expect(names(options.slice(27)).slice(0, 3)).toEqual(['Afghanistan', 'Åland Islands', 'Albania']);
    expect(options.length).toBe(249);
  });

  it('sorts by the names of the chosen language', () => {
    const spanish = countryOptions('es').slice(0, 27).map((option) => option.name);
    expect(spanish[0]).toBe('Alemania');
    expect(spanish).toContain('Países Bajos');
  });

  it('gives the VAT prefix of an EU client other than Spain, and none otherwise', () => {
    expect(vatPrefix('DE')).toBe('DE');
    expect(vatPrefix('GR')).toBe('EL');
    expect(vatPrefix('ES')).toBeUndefined();
    expect(vatPrefix('US')).toBeUndefined();
    expect(vatPrefix('GB')).toBeUndefined();
    expect(vatPrefix(undefined)).toBeUndefined();
  });
});
