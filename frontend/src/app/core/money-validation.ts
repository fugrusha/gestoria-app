import { PathKind, SchemaPath, SchemaPathRules, validate } from '@angular/forms/signals';
import { parseDecimalInput, parsePercentageInput } from './money';

type StringPath<K extends PathKind> = SchemaPath<string, SchemaPathRules.Supported, K>;

/**
 * Signal Forms rules for money and percentage fields held as the user's text.
 * An empty value passes: pair these with `required` where the field is mandatory.
 */
export function validateMoney<K extends PathKind>(path: StringPath<K>, message = 'Enter an amount like 1234.50'): void {
  validate(path, ({ value }) => (isValid(value(), parseDecimalInput) ? undefined : { kind: 'money', message }));
}

export function validatePercentage<K extends PathKind>(path: StringPath<K>, message = 'Enter a percentage from 0 to 100'): void {
  validate(path, ({ value }) => (isValid(value(), parsePercentageInput) ? undefined : { kind: 'percentage', message }));
}

function isValid(text: string, parse: (text: string) => string | undefined): boolean {
  return text.trim() === '' || parse(text) !== undefined;
}
