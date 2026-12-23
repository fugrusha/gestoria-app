import { PathKind, SchemaPath, SchemaPathRules, validate } from '@angular/forms/signals';
import { compareMoney, parseDecimalInput, parsePercentageInput, parseSignedInput } from './money';

type StringPath<K extends PathKind> = SchemaPath<string, SchemaPathRules.Supported, K>;

/** A conditional currency amount rule; empty input is handled separately by `required`. */
export function moneyProblem(text: string, positive: boolean, signed = false): { kind: string; message: string } | undefined {
  if (text.trim() === '') {
    return undefined;
  }
  const amount = signed ? parseSignedInput(text) : parseDecimalInput(text);
  if (amount === undefined) {
    return { kind: 'money', message: 'validation.money' };
  }
  return positive && compareMoney(amount, '0') === 0 ? { kind: 'positive', message: 'validation.positive' } : undefined;
}

/**
 * Signal Forms rules for money and percentage fields held as the user's text.
 * An empty value passes: pair these with `required` where the field is mandatory.
 * Every `message` is a translation key: templates show it with the `t` pipe, so it follows
 * a language change while the form is open.
 */
export function validateMoney<K extends PathKind>(path: StringPath<K>, message = 'validation.money'): void {
  validate(path, ({ value }) => (isValid(value(), parseDecimalInput) ? undefined : { kind: 'money', message }));
}

export function validatePercentage<K extends PathKind>(path: StringPath<K>, message = 'validation.percentage'): void {
  validate(path, ({ value }) => (isValid(value(), parsePercentageInput) ? undefined : { kind: 'percentage', message }));
}

/** The amount must be above zero. Malformed text is left to {@link validateMoney}. */
export function validatePositiveMoney<K extends PathKind>(path: StringPath<K>, message = 'validation.positive'): void {
  validate(path, ({ value }) => (compareMoney(value(), '0') === 0 ? { kind: 'positive', message } : undefined));
}

/**
 * The amount must not be above the one in `limit`. Empty or malformed text, in either field,
 * is left to {@link validateMoney} and `required`.
 */
export function validateNotAbove<K extends PathKind>(
  path: StringPath<K>,
  limit: StringPath<PathKind>,
  message: string,
): void {
  validate(path, ({ value, valueOf }) => (compareMoney(value(), valueOf(limit)) === 1 ? { kind: 'above-limit', message } : undefined));
}

function isValid(text: string, parse: (text: string) => string | undefined): boolean {
  return text.trim() === '' || parse(text) !== undefined;
}
