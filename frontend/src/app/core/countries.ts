import { LOCALE_TAGS, Locale } from './i18n';

/**
 * ISO 3166-1 alpha-2 country codes, for the client country of an income. Names are never written
 * here: they come from `Intl.DisplayNames` in the current language.
 */
const ISO_CODES = `
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ
BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ
DE DJ DK DM DO DZ
EC EE EG EH ER ES ET
FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY
HK HM HN HR HT HU
ID IE IL IM IN IO IQ IR IS IT
JE JM JO JP
KE KG KH KI KM KN KP KR KW KY KZ
LA LB LC LI LK LR LS LT LU LV LY
MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
NA NC NE NF NG NI NL NO NP NR NU NZ
OM
PA PE PF PG PH PK PL PM PN PR PS PT PW PY
QA
RE RO RS RU RW
SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ
TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ
UA UG UM US UY UZ
VA VC VE VG VI VN VU
WF WS
YE YT
ZA ZM ZW
`
  .split(/\s+/)
  .filter(Boolean);

/**
 * The EU member states and the prefix of their VAT numbers. Greece is the one whose prefix (EL)
 * differs from its ISO code (GR). Mirrors the backend's `app/core/eu.py`; both are checked against
 * the same explicit table in their specs. The UK and Northern Ireland are not EU for services.
 */
export const EU_VAT_PREFIX: Readonly<Record<string, string>> = {
  AT: 'AT', BE: 'BE', BG: 'BG', CY: 'CY', CZ: 'CZ', DE: 'DE', DK: 'DK',
  EE: 'EE', ES: 'ES', FI: 'FI', FR: 'FR', GR: 'EL', HR: 'HR', HU: 'HU',
  IE: 'IE', IT: 'IT', LT: 'LT', LU: 'LU', LV: 'LV', MT: 'MT', NL: 'NL',
  PL: 'PL', PT: 'PT', RO: 'RO', SE: 'SE', SI: 'SI', SK: 'SK',
}; // prettier-ignore

export const COUNTRY_CODES: readonly string[] = ISO_CODES;

export interface CountryOption {
  code: string;
  name: string;
  /** An EU member state, listed before the rest. */
  eu: boolean;
}

/** A country's name in the given language; an unknown code is returned as is. */
export function countryName(code: string, locale: Locale): string {
  if (!ISO_CODES.includes(code)) {
    return code;
  }
  try {
    return new Intl.DisplayNames([LOCALE_TAGS[locale]], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Every country for a select: EU members first, then the rest, each group sorted by name. */
export function countryOptions(locale: Locale): CountryOption[] {
  const collator = new Intl.Collator(LOCALE_TAGS[locale]);
  return ISO_CODES.map((code) => ({ code, name: countryName(code, locale), eu: code in EU_VAT_PREFIX })).sort(
    (a, b) => Number(b.eu) - Number(a.eu) || collator.compare(a.name, b.name),
  );
}

/** The VAT prefix an EU client's tax id must start with; none for Spain and non-EU countries. */
export function vatPrefix(code: string | undefined): string | undefined {
  return code === undefined || code === 'ES' ? undefined : EU_VAT_PREFIX[code];
}
