/** What was finished and written while playing, to add to the note at the end. */

import { inOrder } from '@/domain/basics/order';
import type { Entry } from '@/domain/journal/entry';
import { titleOf } from '@/domain/writing/markdown';

/** Something done or written down while playing, in the player's own words. */
export type Happened = { id: string; text: string };

const mostShown = 8;

/**
 * What was finished and written since a session started, for a note about it. Finished things come
 * first, because they say most about what was done. Whatever is hidden in any part stays out.
 */
export function happenedSince(entries: Entry[], started: string): Happened[] {
  const at = (when: string | null) => when !== null && when >= started;
  const open = entries.filter(({ hidden, parentId }) => hidden.length === 0 && !parentId);
  const done = open.flatMap((entry) => [
    ...(at(entry.doneAt) ? [{ id: entry.id, text: entry.text, when: entry.doneAt! }] : []),
    // The steps say nothing new about a list that is finished.
    ...(entry.doneAt ? [] : entry.steps.filter(({ doneAt }) => at(doneAt))).map((step) => ({
      id: step.id,
      text: step.text,
      when: step.doneAt!,
    })),
  ]);
  const written = open
    // A to-do that is still open is where they are going, not what they did.
    .filter(({ kind, createdAt, doneAt }) => kind !== 'todo' && !doneAt && at(createdAt))
    .map(({ id, text, createdAt }) => ({ id, text, when: createdAt }));
  const seen = new Set<string>();
  return [done, written]
    .flatMap((part) => part.sort((a, b) => inOrder(a.when, b.when)))
    .map(({ id, text }) => ({ id, text: titleOf(text) }))
    .filter(({ text }) => text && !seen.has(text) && seen.add(text))
    .slice(0, mostShown);
}

const linesOf = (note: string | null) => (note ?? '').split('\n');

export const says = (note: string | null, text: string) => linesOf(note).some((line) => line.trim() === text);

/** The note with this on a line of its own, or without it when it was there. Nothing else in it changes. */
export function toggleLine(note: string | null, text: string): string {
  if (says(note, text)) {
    return linesOf(note)
      .filter((line) => line.trim() !== text)
      .join('\n');
  }
  return note?.trim() ? `${note.trimEnd()}\n${text}` : text;
}
