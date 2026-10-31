/**
 * Dates travel as ISO strings ("2026-07-03") and are shown as DD/MM/YYYY in both languages,
 * the way Spanish invoices and AEAT write them. Formatting is by string, so no time zone can
 * move a date to the day before. A value that is not an ISO date is returned as is.
 */
export function formatDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return match === null ? iso : `${match[3]}/${match[2]}/${match[1]}`;
}
