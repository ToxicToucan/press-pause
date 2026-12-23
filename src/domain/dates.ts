const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** Counts calendar days on this phone, so 11 PM last night is "Yesterday". */
export function describeDay(instant: string, now = new Date()): string {
  const from = startOfDay(new Date(instant)).getTime();
  // Rounding absorbs the 23 and 25 hour days around clock changes.
  const days = Math.round((startOfDay(now).getTime() - from) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

/** Today on this phone's calendar, such as 2026-12-24. */
export const today = (now = new Date()) =>
  [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

/** A day such as 2026-12-24 in the phone's own words. It has no time zone, so it never shifts. */
export const formatDate = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { dateStyle: 'long', timeZone: 'UTC' });

/** Whether this phone's region writes December 24 as 24/12. */
export const writesDayFirst = () =>
  new Date(Date.UTC(2026, 11, 24)).toLocaleDateString(undefined, { timeZone: 'UTC' }).startsWith('24');
