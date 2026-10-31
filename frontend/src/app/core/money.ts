// Money and percentages are decimal strings end to end (design D5): the backend
// rounds to the cent with ROUND_HALF_UP, so nothing here converts to a number
// for arithmetic.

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

/** Like {@link parseDecimalInput}, additionally requiring a value from 0 to 100. */
export function parsePercentageInput(text: string): string | undefined {
  const normalized = parseDecimalInput(text);
  // A range check only: at most two decimals means this comparison is exact.
  return normalized !== undefined && Number(normalized) <= 100 ? normalized : undefined;
}

/**
 * Formats a backend money string for display: always two fractional digits,
 * dot decimal, no grouping. The digits are never changed; a value that is not a
 * plain decimal is returned as is.
 */
export function formatMoney(value: string): string {
  const match = /^(-?\d+)(?:\.(\d+))?$/.exec(value);
  if (match === null) {
    return value;
  }
  const [, whole, fraction = ''] = match;
  return `${whole}.${fraction.padEnd(2, '0')}`;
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
 * `undefined` when either is not a valid amount (see {@link parseDecimalInput}).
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
  const parsed = parseDecimalInput(text);
  if (parsed === undefined) {
    return undefined;
  }
  const [whole, fraction = ''] = parsed.split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}
