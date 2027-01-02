/** What Siri, Shortcuts and the Action button can ask the app for. modules/app-shortcuts has the same names. */

export const askedOutside = {
  recap: { say: 'Read my recap', does: 'Reads where you left off.' },
  note: { say: 'Add a note', does: 'Listens, and types up what you say.' },
  start: { say: 'Start my timer', does: 'Starts a session, or goes on with one.' },
  pause: { say: 'Pause my timer', does: 'Your session stays open.' },
  end: { say: 'End my session', does: 'Asks where you stopped.' },
} as const;

export type AskedOutside = keyof typeof askedOutside;

/** An older one was meant for a moment that is over, such as when the app couldn't open then. */
const longestWait = 2 * 60_000;

/** What was left for the app, or null for nothing, something unknown, or something too old. */
export function toAsked(found: unknown, now: number): { what: AskedOutside; at: number } | null {
  const { what, at } = (found ?? {}) as { what?: unknown; at?: unknown };
  if (typeof what !== 'string' || !Object.hasOwn(askedOutside, what) || typeof at !== 'number') return null;
  return now - at <= longestWait ? { what: what as AskedOutside, at } : null;
}
