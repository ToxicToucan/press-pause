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
