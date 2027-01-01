/** Says days in words, such as "yesterday" or "3 weeks ago". */

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** So long that a player may not remember where they were. */
const longBreak = 21;

/** Nobody counts in days after a while. */
const roughly = (days: number): [count: number, unit: string] =>
  days < 180
    ? [Math.round(days / 7), 'week']
    : days < 700
      ? [Math.round(days / 30.4), 'month']
      : [Math.round(days / 365), 'year'];

/** "7 weeks", for a break. Null while it isn't a long one. */
export function describeBreak(since: string, now: Date): string | null {
  const days = daysSince(since, now);
  if (days < longBreak) return null;
  return roughly(days).join(' ') + 's';
}

/** Rounding absorbs the 23 and 25 hour days around clock changes. */
const daysSince = (instant: string, now: Date) =>
  Math.round((startOfDay(now).getTime() - startOfDay(new Date(instant)).getTime()) / 86_400_000);

/** Counts calendar days on this phone, so 11 PM last night is "Yesterday". On a page `now` is `useToday()`. */
export function describeDay(instant: string, now: Date): string {
  const days = daysSince(instant, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < longBreak) return `${days} days ago`;
  const [count, unit] = roughly(days);
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}

/** Today on this phone's calendar, such as 2026-12-24. */
export const today = (now = new Date()) =>
  [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

/**
 * A day such as 2026-12-24 in the phone's own words. It has no time zone, so it never shifts. Also takes
 * a month such as 2026-12, or only a year.
 */
export const formatDate = (day: string) =>
  day.length === 4
    ? day
    : new Date(`${day.length === 7 ? `${day}-01` : day}T00:00:00Z`).toLocaleDateString(
        undefined,
        day.length === 7
          ? { month: 'long', year: 'numeric', timeZone: 'UTC' }
          : { dateStyle: 'long', timeZone: 'UTC' },
      );

/** Whether this phone's region writes December 24 as 24/12. */
export const writesDayFirst = () =>
  new Date(Date.UTC(2026, 11, 24)).toLocaleDateString(undefined, { timeZone: 'UTC' }).startsWith('24');
