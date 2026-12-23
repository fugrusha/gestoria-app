// Money and percentages are decimal strings end to end (design D5): the backend
// rounds to the cent with ROUND_HALF_UP, so nothing here converts to a number
// for arithmetic.

import type { Locale } from './i18n';

const DECIMAL = /^\d+(\.\d{1,2})?$/;

/**
 * Turns what a user typed into the dot-decimal string the backend expects, or
 * `undefined` if it is not a valid amount. Accepts a comma as the decimal
 * separator, trims whitespace and keeps the digits exactly as typed (no padding
 * or rounding). Amounts are unsigned with at most two fractional digits, so
 * "1.234" is rejected rather than guessed to be 1234 or 1.23.
 */
export function parseDecimalInput(text: string): string | undefined {
  const normalized = text.trim().replace(',', '.');
  return DECIMAL.test(normalized) ? normalized : undefined;
}

/**
 * {@link parseDecimalInput} with an optional leading minus: the amounts of a factura rectificativa are
 * differences from the invoice it corrects, so they may be below zero.
 */
export function parseSignedInput(text: string): string | undefined {
  const trimmed = text.trim();
  const amount = parseDecimalInput(trimmed.replace(/^-/, ''));
  return amount === undefined || !trimmed.startsWith('-') ? amount : `-${amount}`;
}

/** The same amount with its sign turned, as text; no arithmetic. */
export function negate(amount: string): string {
  return amount.startsWith('-') ? amount.slice(1) : `-${amount}`;
}

const RATE = /^\d+(\.\d{1,8})?$/;

/**
 * Turns what a user typed as an exchange rate into the dot-decimal string the backend expects, or `undefined`
 * if it is not one. Like {@link parseDecimalInput} (comma accepted, digits kept as typed) but with up to eight
 * fractional digits, the backend's limit, and the value must be above zero. Nine decimals are rejected rather
 * than rounded, so what is stored is what was typed.
 */
export function parseRateInput(text: string): string | undefined {
  const normalized = text.trim().replace(',', '.');
  return RATE.test(normalized) && /[1-9]/.test(normalized) ? normalized : undefined;
}

/** Like {@link parseDecimalInput}, additionally requiring a value from 0 to 100. */
export function parsePercentageInput(text: string): string | undefined {
  const normalized = parseDecimalInput(text);
  // A range check only: at most two decimals means this comparison is exact.
  return normalized !== undefined && Number(normalized) <= 100 ? normalized : undefined;
}

/**
 * Formats a backend money string for display in `locale`, from its digits alone: always two
 * fractional digits, grouped in thousands (Spanish groups four-digit amounts too, as AEAT
 * does), with a true minus sign (U+2212). `currency` adds the euro sign: "1.234,56 €" in
 * Spanish, "€1,234.56" in English. A value that is not a plain decimal is returned as is.
 */
export function formatMoney(value: string, locale: Locale = 'es', currency = false): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (match === null) {
    return value;
  }
  const [, sign, whole, fraction = ''] = match;
  const [group, decimal] = locale === 'es' ? ['.', ','] : [',', '.'];
  const digits = `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, group)}${decimal}${fraction.padEnd(2, '0')}`;
  const minus = sign && isNegative(value) ? '\u2212' : '';
  if (!currency) {
    return `${minus}${digits}`;
  }
  return locale === 'es' ? `${minus}${digits}\u00a0€` : `${minus}€${digits}`;
}

/**
 * The amount as typed into AEAT's Sede Electrónica: comma decimal, two digits, no grouping
 * and an ASCII minus, e.g. "1618,51". A value that is not a plain decimal is returned as is.
 */
export function formatAeat(value: string): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (match === null) {
    return value;
  }
  const [, sign, whole, fraction = ''] = match;
  return `${sign && isNegative(value) ? '-' : ''}${whole},${fraction.padEnd(2, '0')}`;
}

/** A rate such as "21.00" or "10.5" as "21 %" / "10,5 %" in Spanish and "21%" / "10.5%" in English. */
export function formatPercent(value: string, locale: Locale = 'es'): string {
  const match = /^(\d+)(?:\.(\d*?))?0*$/.exec(value);
  if (match === null) {
    return value;
  }
  const [, whole, fraction = ''] = match;
  const number = fraction ? `${whole}${locale === 'es' ? ',' : '.'}${fraction}` : whole;
  return locale === 'es' ? `${number}\u00a0%` : `${number}%`;
}

/**
 * Whether a backend amount is below zero, read from its sign. `compareMoney` only takes
 * unsigned input, so this is how a signed report figure is told apart; "-0.00" is zero.
 */
export function isNegative(value: string): boolean {
  return /^-[\d.]*[1-9]/.test(value);
}

/**
 * Orders two amounts exactly, as integer cents, so no floating point is involved.
 * `undefined` when either is not a valid amount (see {@link parseSignedInput}).
 */
export function compareMoney(a: string, b: string): -1 | 0 | 1 | undefined {
  const left = toCents(a);
  const right = toCents(b);
  if (left === undefined || right === undefined) {
    return undefined;
  }
  return left < right ? -1 : left > right ? 1 : 0;
}

function toCents(text: string): bigint | undefined {
  const parsed = parseSignedInput(text);
  if (parsed === undefined) {
    return undefined;
  }
  const [whole, fraction = ''] = parsed.replace('-', '').split('.');
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return parsed.startsWith('-') ? -cents : cents;
}
