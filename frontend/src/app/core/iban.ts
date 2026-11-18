/** An IBAN in groups of four characters, the way it is read and printed. The stored string has no spaces. */
export function formatIban(value: string): string {
  return value.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');
}

/** The form an IBAN is stored and compared in: no whitespace, upper case. A filter uses it on both sides. */
export function compactIban(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}
