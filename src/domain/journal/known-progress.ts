/** How far along a game's to-dos are, taken together. */

import { fraction } from './counter';
import { checklistOf, type Entry } from './entry';

/**
 * How far along the player's own to-dos are together, each one counting the same.
 * Null when fewer than two can be measured. It says nothing about the game itself,
 * so it never fills in Story or Overall by itself.
 */
export function knownProgress(entries: Entry[]): { percent: number; counted: number; left: number } | null {
  // Steps are inside their checklist already, and a hidden part must not show through a number.
  const goals = entries.filter(
    ({ kind, parentId, hidden }) => kind === 'todo' && !parentId && !hidden.length,
  );
  const parts = goals
    .map(({ doneAt, counter, steps }) => {
      if (doneAt) return 1;
      if (counter.count !== null) return fraction(counter);
      return checklistOf(steps)?.fraction ?? 0;
    })
    .filter((part) => part !== null);
  if (parts.length < 2) return null;
  const mean = parts.reduce((sum, part) => sum + part, 0) / parts.length;
  // Never rounds up to done.
  const percent = mean === 1 ? 100 : Math.min(99.9, Math.round(mean * 1000) / 10);
  return { percent, counted: parts.length, left: goals.length - parts.length };
}
