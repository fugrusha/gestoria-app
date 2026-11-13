import { EU_VAT_PREFIX } from '../core/countries';

/**
 * The English sentence suggested for an income's notes, by operation type and client country. The
 * invoice is in English, so these stay English in both app languages; the one Spanish phrase is the
 * legal term RD 1619/2012 art. 6.1.m words in Spanish. The basis for each is in
 * `ai-docs/invoice-legal-research.md`. They are suggestions the user can edit; the backend only prints
 * the notes as stored.
 *
 * | operation type | client country | suggestion |
 * | non-subject | an EU member other than Spain | reverse charge, place of supply, customer VAT no. |
 * | non-subject | any other country | not subject to Spanish VAT, never the reverse-charge wording |
 * | exempt | any | "VAT-exempt transaction." (the user adds the article) |
 * | otherwise (taxable, reverse charge, non-subject with Spain or no country) | | none |
 *
 * A domestic reverse charge needs the specific art. 84.Uno.2.º letter, which the app cannot guess.
 */
export function legalMention(operationType: string, country: string, taxId: string): string {
  if (operationType === 'exempt') {
    return 'VAT-exempt transaction.';
  }
  if (operationType !== 'non_subject' || country === '' || country === 'ES') {
    return '';
  }
  if (country in EU_VAT_PREFIX) {
    const customer = taxId.trim() === '' ? '' : ` Customer VAT no.: ${taxId.trim()}.`;
    return (
      'Reverse charge (Inversión del sujeto pasivo). VAT not charged: services supplied to a business established in ' +
      'another EU Member State; place of supply is the customer’s establishment (art. 69.Uno.1.º Ley 37/1992; ' +
      'art. 44 Directive 2006/112/EC). The recipient is liable for the VAT (art. 196 Directive 2006/112/EC).' +
      customer
    );
  }
  return (
    'Not subject to Spanish VAT: services supplied to a business established outside the European Union; place of ' +
    'supply outside the Spanish VAT territory (arts. 4 and 69.Uno.1.º Ley 37/1992).'
  );
}
