import { legalMention } from './legal-mention';

describe('legalMention', () => {
  it('gives an EU business client the reverse-charge sentence with its VAT number', () => {
    const text = legalMention('non_subject', 'DE', 'DE123456789');

    expect(text).toContain('Reverse charge (Inversión del sujeto pasivo)');
    expect(text).toContain('VAT not charged');
    expect(text).toContain('place of supply is the customer’s establishment');
    expect(text).toContain('art. 69.Uno.1.º Ley 37/1992');
    expect(text).toContain('art. 44 Directive 2006/112/EC');
    expect(text).toContain('art. 196 Directive 2006/112/EC');
    expect(text.endsWith('Customer VAT no.: DE123456789.')).toBe(true);
  });

  it('ends the EU sentence without the number when the tax id is empty', () => {
    const text = legalMention('non_subject', 'FR', '  ');

    expect(text.endsWith('(art. 196 Directive 2006/112/EC).')).toBe(true);
    expect(text).not.toContain('Customer VAT no.');
  });

  it('treats Greece, whose VAT prefix is EL, as an EU member', () => {
    expect(legalMention('non_subject', 'GR', 'EL123456789')).toContain('Reverse charge');
  });

  it('says a client outside the EU is not subject to Spanish VAT, never reverse charge', () => {
    for (const country of ['GB', 'US', 'CH']) {
      const text = legalMention('non_subject', country, 'X1');

      expect(text).toContain('Not subject to Spanish VAT');
      expect(text).toContain('established outside the European Union');
      expect(text).toContain('arts. 4 and 69.Uno.1.º Ley 37/1992');
      expect(text.toLowerCase()).not.toContain('reverse charge');
      expect(text.toLowerCase()).not.toContain('inversión del sujeto pasivo');
    }
  });

  it('suggests only the plain sentence for an exempt operation, whatever the country', () => {
    expect(legalMention('exempt', '', '')).toBe('VAT-exempt transaction.');
    expect(legalMention('exempt', 'DE', 'DE1')).toBe('VAT-exempt transaction.');
  });

  it('suggests nothing for taxable, reverse charge, or non-subject with Spain or no country', () => {
    expect(legalMention('', 'DE', 'DE1')).toBe('');
    expect(legalMention('taxable', 'GB', '')).toBe('');
    expect(legalMention('reverse_charge', 'DE', 'DE1')).toBe('');
    expect(legalMention('non_subject', 'ES', 'B1')).toBe('');
    expect(legalMention('non_subject', '', '')).toBe('');
  });
});
