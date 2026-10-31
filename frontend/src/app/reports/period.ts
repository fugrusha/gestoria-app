export type Quarter = 1 | 2 | 3 | 4;

/** A calendar year and quarter, the period every AEAT quarterly report is computed for. */
export interface Period {
  year: number;
  quarter: Quarter;
}

export const QUARTERS: readonly Quarter[] = [1, 2, 3, 4];

/** The calendar quarter `now` falls in: 1 January to 31 March is Q1, and so on. */
export function defaultPeriod(now: Date = new Date()): Period {
  return { year: now.getFullYear(), quarter: (Math.floor(now.getMonth() / 3) + 1) as Quarter };
}

/** The year choices offered: the current year and the previous `back` years, newest first. */
export function yearOptions(now: Date = new Date(), back = 6): number[] {
  const current = now.getFullYear();
  return Array.from({ length: back + 1 }, (_, offset) => current - offset);
}

/** First day of each quarter, as DD/MM; the report notes add the year. */
export const QUARTER_START: Record<Quarter, string> = {
  1: '01/01',
  2: '01/04',
  3: '01/07',
  4: '01/10',
};

/** Last day of each quarter, as DD/MM. */
export const QUARTER_END: Record<Quarter, string> = {
  1: '31/03',
  2: '30/06',
  3: '30/09',
  4: '31/12',
};
