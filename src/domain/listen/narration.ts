/** What Listen says, line by line. */

import { lastTheory, whatItNeeds } from '@/domain/journal/clues';
import { nextReminder } from '@/domain/journal/counter';
import { didLabel, goingLabel, type SavedGoing } from '@/domain/sessions/going';
import { checklistOf, sortEntries, type Entry } from '@/domain/journal/entry';
import { doneMark, toWords } from '@/domain/writing/markdown';
import type { Place } from '@/domain/world/place';
import { buildRecap, type Recap, type RecapLine } from '@/domain/sessions/recap';
import type { Session } from '@/domain/sessions/session';

/** What can be read aloud. Saved, so the names never change. */
export const listenModes = {
  quick: 'Quick',
  standard: 'Full recap',
  objectives: 'To-dos',
  discoveries: 'To solve',
} as const;
export type ListenMode = keyof typeof listenModes;

export const toListenMode = (saved: string | null): ListenMode =>
  saved !== null && Object.hasOwn(listenModes, saved) ? (saved as ListenMode) : 'quick';

/** One sentence or two that are said together, and the record they come from. */
export type Statement = { id: string; text: string; source: RecapLine['source'] | null };

/** Long lists are tiring to hear, so the rest stays on the page. */
const mostRead = 8;

const ticked = new RegExp(`${doneMark}(.*?)[.,;:]?$`, 'gm');

/** Ends like a sentence, so the voice pauses. Keeps the player's own ending. */
export const sentence = (text: string) => asSentence(toWords(text));

/** The same for words that have no signs left in them. */
export const asSentence = (text: string) => {
  const flat = text
    // The ear needs a word for a ticked box, and has no use for an address.
    .replace(ticked, '$1, done')
    .replace(/https?:\/\/\S+/gi, 'a link')
    // A line of a list ends like a sentence too.
    .replace(/([^\s.!?…,;:。！？])[^\S\n]*\n\s*(?=\S)/g, '$1. ')
    .replace(/\s+/g, ' ')
    .trim();
  return /[.!?…。！？]["'”’)]?$/.test(flat) ? flat : `${flat}.`;
};

/** "Castle › East Hall" said the way people do. */
const spoken = (place: string) => place.split(/\s*[›>]\s*/).join(', ');

/** The goal, where it stands and the next reminder, all as the player wrote them. */
function sayTodo(entry: Entry): string {
  const { counter, steps, reminders } = entry;
  const parts = [sentence(entry.text)];
  if (counter.count !== null) {
    const { count, target, unit } = counter;
    parts.push(
      `You recorded ${count}${target === null ? '' : ` out of ${target}`}${unit ? ` ${unit}` : ''}.`,
    );
    const next = nextReminder(reminders, count);
    if (next) {
      parts.push(
        sentence(`${next.at - count} more to reach ${next.at}${next.text ? `, then: ${next.text}` : ''}`),
      );
    }
  } else {
    const checklist = checklistOf(steps);
    if (checklist) parts.push(`${checklist.done} out of ${checklist.total} steps done.`);
  }
  return parts.join(' ');
}

/** A note, with what it needs and the last theory. */
function sayDiscovery(entry: Entry, all: Entry[]): string {
  const { text, place, needsReturn } = entry;
  const needs = whatItNeeds(entry, all);
  const theory = lastTheory(entry);
  return [
    sentence(text),
    place && `In ${sentence(spoken(place))}`,
    needs && sentence(`It needs: ${needs}`),
    // Said as a guess, so it never sounds like a fact.
    theory && sentence(`Your theory: ${theory}`),
    needsReturn && 'You wanted to go back.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** How far the nearest reminder is. Null without one. */
function untilReminder({ counter, reminders }: Entry): number | null {
  if (counter.count === null) return null;
  const next = nextReminder(reminders, counter.count);
  return next ? next.at - counter.count : null;
}

/**
 * The words to say, from the same visible records as the written recap. Hidden parts were taken
 * out in storage already. Nothing is guessed, and what isn't there is left out.
 */
export function narrate(
  mode: ListenMode,
  sessions: Session[],
  entries: Entry[],
  places: Place[] = [],
  goings: SavedGoing[] = [],
): Statement[] {
  const recap = buildRecap(sessions, entries, places, goings);
  const { todos, discoveries } = sortEntries(entries);
  const active = discoveries.filter(({ stage }) => stage !== 'aside');
  const tell = (entry: Entry) => sayDiscovery(entry, entries);
  const fromEntry =
    (say: (entry: Entry) => string) =>
    (entry: Entry): Statement => ({
      id: entry.id,
      text: say(entry),
      source: { kind: 'entry', id: entry.id },
    });
  /** A heading and what is under it, up to as many as anyone wants to hear. */
  const list = (label: string, all: Entry[], say: (entry: Entry) => string): Statement[] =>
    all.length === 0
      ? []
      : [
          { id: label, text: `${label}.`, source: null },
          ...all.slice(0, mostRead).map(fromEntry(say)),
          ...(all.length > mostRead
            ? [
                {
                  id: `${label} more`,
                  text: `And ${all.length - mostRead} more in your journal.`,
                  source: null,
                },
              ]
            : []),
        ];

  if (mode === 'objectives') return list('To do', todos, sayTodo);
  if (mode === 'discoveries') return list('Still to solve', active, tell);

  const from = (id: Recap['sections'][number]['id'], say: (text: string) => string): Statement[] => {
    const section = recap.sections.find((other) => other.id === id);
    if (!section) return [];
    return section.lines.map((line) => ({ id: line.id, text: say(line.text), source: line.source }));
  };
  const nearest = todos
    .filter((entry) => untilReminder(entry) !== null && entry.id !== recap.going?.todoId)
    .sort((a, b) => untilReminder(a)! - untilReminder(b)!)[0];
  // What is behind the player is always said before where they were going, and never mixed with it.
  const lately = from('lately', (text) => sentence(`Last time: ${text}`));
  const happened = from('notes', (text) => sentence(`${didLabel}: ${text}`));
  const stopped = from('stopped', (text) => sentence(`You stopped in ${spoken(text)}`));
  const finished = from('finished', (text) => sentence(`Done since then: ${text}`));
  const next = from('next', (text) => sentence(`${goingLabel}: ${text}`));
  if (mode === 'quick') {
    // Without a place, what happened says best where the story is.
    const did = stopped.length > 0 ? stopped : happened;
    const goal =
      nearest ??
      (did.length + next.length < 2 ? todos.find(({ id }) => id !== recap.going?.todoId) : undefined);
    return [...lately, ...did, ...finished, ...next, ...(goal ? [fromEntry(sayTodo)(goal)] : [])];
  }
  const listed = (id: 'todos' | 'here' | 'elsewhere', say: (entry: Entry) => string): Statement[] => {
    const section = recap.sections.find((other) => other.id === id);
    if (!section) return [];
    const shown = section.lines.flatMap(({ id: entry }) => entries.find((other) => other.id === entry) ?? []);
    return [
      { id, text: `${section.label}.`, source: null },
      ...shown.map(fromEntry(say)),
      ...(section.more > 0
        ? [{ id: `${id} more`, text: `And ${section.more} more in your journal.`, source: null }]
        : []),
    ];
  };
  return [
    ...lately,
    ...happened,
    ...from('accomplished', (text) => sentence(`You got done: ${text}`)),
    ...from('doing', (text) => sentence(`You were doing this: ${text}`)),
    ...stopped,
    ...from('save', (text) => sentence(`Your save: ${text}`)),
    ...finished,
    ...next,
    ...listed('todos', sayTodo),
    ...listed('here', tell),
    ...listed('elsewhere', tell),
    ...from('latest', sentence),
  ];
}
