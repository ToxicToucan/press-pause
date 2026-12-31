/** Builds the recap from the player's own words. It never makes anything up. */

import { lastTheory, stages, whatItNeeds } from '@/domain/journal/clues';
import { describeCount, nextReminder } from '@/domain/journal/counter';
import { checklistOf, describeChecklist, sortEntries, type Entry } from '@/domain/journal/entry';
import { toWords } from '@/domain/writing/markdown';
import { pathSeparator, placePath, sameName, type Place } from '@/domain/world/place';

import { doneSince, goingLabel, goingOf, withWords, type Going, type SavedGoing } from './going';
import { isUneventful, type Session } from './session';

/**
 * A recap is only ever the player's own words, picked by the rules below.
 * Nothing is guessed, and every line says which record it came from.
 */
export type RecapLine = {
  /** Stays the same for the same record, so it can be read aloud and linked later. */
  id: string;
  text: string;
  /** How far a counted to-do is, such as "17/20 spiders", or what a discovery needs. */
  count?: string;
  source: { kind: 'session' | 'entry' | 'going'; id: string };
  /** When the player wrote it. */
  at: string;
};

export type RecapSection = {
  id:
    | 'lately'
    | 'notes'
    | 'accomplished'
    | 'doing'
    | 'stopped'
    | 'save'
    | 'finished'
    | 'next'
    | 'todos'
    | 'here'
    | 'elsewhere'
    | 'latest';
  label: string;
  lines: RecapLine[];
  /** How many more there are than the lines shown. */
  more: number;
};

export type Recap = {
  /** The stopping point it starts from. Null until the player writes one. */
  session: Session | null;
  /** The last one played that says anything: that one, or a newer one where nothing much happened. */
  latest: Session | null;
  /** Where they are going. Its to-do can be done by now, and then it isn't in the sections anymore. */
  going: Going | null;
  sections: RecapSection[];
};

const mostLines = 3;

/** The sections about what is behind the player. They always come before `next`, and apart from it. */
export const didSections: readonly RecapSection['id'][] = [
  'lately',
  'notes',
  'accomplished',
  'doing',
  'stopped',
  'save',
  'finished',
];

/** The place itself or anything inside it. A stopping point can name any level of the path. */
function isThere(path: string | null, stoppedAt: string | null): boolean {
  if (!path || !stoppedAt) return false;
  const levels = path.split(pathSeparator);
  return levels.some(
    (name, level) =>
      sameName(name, stoppedAt) || sameName(levels.slice(0, level + 1).join(pathSeparator), stoppedAt),
  );
}

/** The last one that says where the player was. */
export const latestSession = (sessions: Session[]): Session | null =>
  withWords(sessions).find((session) => !isUneventful(session)) ?? null;

/** What was done in a session, in one line. Empty when it only says what comes next. */
export const didIn = ({ place, doing, accomplished, notes }: Session): string =>
  toWords(notes || accomplished || [place, doing].filter(Boolean).join(': '));

/** A few words on how far along something is. */
function howFar(entry: Entry, all: Entry[]): string | undefined {
  const { kind, stage, counter, steps, reminders } = entry;
  if (kind === 'discovery') {
    const needs = whatItNeeds(entry, all);
    const theory = lastTheory(entry);
    const parts = [
      stage && stages[stage],
      needs && `Needs: ${needs}`,
      theory && `Theory: ${toWords(theory)}`,
    ];
    return parts.filter(Boolean).join(' · ') || undefined;
  }
  if (counter.count !== null) {
    const next = nextReminder(reminders, counter.count);
    return `${describeCount(counter)}${next ? `, ${next.at - counter.count} more to reach ${next.at}` : ''}`;
  }
  const checklist = checklistOf(steps);
  return checklist ? describeChecklist(checklist) : undefined;
}

/** Builds the recap, section by section. One without lines is left out. */
export function buildRecap(
  sessions: Session[],
  entries: Entry[],
  places: Place[] = [],
  goings: SavedGoing[] = [],
): Recap {
  const session = latestSession(sessions);
  const latest = withWords(sessions)[0] ?? null;
  const going = goingOf(sessions, goings, entries);
  const { todos, discoveries: open, notes } = sortEntries(entries);
  // Set aside means not to be reminded of it.
  const discoveries = open.filter(({ stage }) => stage !== 'aside');
  const sections: RecapSection[] = [];

  const add = (id: RecapSection['id'], label: string, lines: RecapLine[]) => {
    if (lines.length === 0) return;
    sections.push({
      id,
      label,
      lines: lines.slice(0, mostLines),
      more: Math.max(0, lines.length - mostLines),
    });
  };
  /** A section with one text of a session. */
  const fromSession = (id: RecapSection['id'], label: string, text: string | null, from = session) =>
    add(
      id,
      label,
      from && text
        ? [
            {
              id: `${from.id}/${id}`,
              text: toWords(text),
              source: { kind: 'session', id: from.id },
              at: from.playedAt,
            },
          ]
        : [],
    );
  const fromEntries = (list: Entry[]) =>
    list.map((entry): RecapLine => ({
      id: entry.id,
      text: toWords(entry.text),
      ...(howFar(entry, entries) && { count: howFar(entry, entries) }),
      source: { kind: 'entry', id: entry.id },
      at: entry.createdAt,
    }));

  if (latest !== session) fromSession('lately', 'Last time', latest?.notes ?? null, latest);
  fromSession('notes', 'What happened', session?.notes ?? null);
  fromSession('accomplished', 'You got done', session?.accomplished ?? null);
  fromSession('doing', 'You were doing', session?.doing ?? null);
  fromSession('stopped', 'Where you stopped', session?.place ?? null);
  // The last one they named stays right until they name another. A hidden one is never passed over in silence for an older one.
  const savedIn =
    withWords(sessions).find(({ saveSlot, hidden }) => saveSlot || hidden.includes('saveSlot')) ?? null;
  fromSession('save', 'Which save', savedIn?.saveSlot ?? null, savedIn);
  add('finished', 'Done since then', fromEntries(doneSince(session, sessions, goings, entries)));
  if (going?.todo && !going.todo.doneAt) add('next', goingLabel, fromEntries([going.todo]));
  if (going?.text) {
    const { source, at } = going;
    add('next', goingLabel, [{ id: `${source.id}/next`, text: toWords(going.text), source, at }]);
  }
  add('todos', 'Still to do', fromEntries(todos.filter(({ id }) => id !== going?.todoId)));
  const stoppedAt = session?.place ?? null;
  const here = discoveries.filter(
    ({ place, otherPlaceIds }) =>
      isThere(place, stoppedAt) || otherPlaceIds.some((id) => isThere(placePath(id, places), stoppedAt)),
  );
  add('here', 'Still to solve here', fromEntries(here));
  add(
    'elsewhere',
    here.length > 0 ? 'Still to solve elsewhere' : 'Still to solve',
    fromEntries(discoveries.filter((entry) => !here.includes(entry))),
  );
  // Without a stopping point, the newest notes are the best reminder there is.
  if (!session) add('latest', 'Your latest notes', fromEntries(notes));
  return { session, latest, going, sections };
}
