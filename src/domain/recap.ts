import { lastTheory, stages, whatItNeeds } from './clues';
import { describeCount, nextReminder } from './counter';
import { checklistOf, describeChecklist, sortEntries, type Entry } from './entry';
import { toWords } from './markdown';
import { pathSeparator, placePath, sameName, type Place } from './place';
import { isBlankSession, isUneventful, type Session } from './session';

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
  source: { kind: 'session' | 'entry'; id: string };
  /** When the player wrote it. */
  at: string;
};

export type RecapSection = {
  id: 'lately' | 'stopped' | 'next' | 'doing' | 'todos' | 'here' | 'elsewhere' | 'accomplished' | 'notes';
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
  sections: RecapSection[];
};

const mostLines = 3;

/** The place itself or anything inside it. A stopping point can name any level of the path. */
function isThere(path: string | null, stoppedAt: string | null): boolean {
  if (!path || !stoppedAt) return false;
  const levels = path.split(pathSeparator);
  return levels.some(
    (name, level) =>
      sameName(name, stoppedAt) || sameName(levels.slice(0, level + 1).join(pathSeparator), stoppedAt),
  );
}

/** The ones with something written in them, newest first. Time alone says nothing about where you were. */
const withWords = (sessions: Session[]) =>
  sessions
    .filter((session) => session.hidden.length > 0 || !isBlankSession(session))
    .sort((a, b) => b.playedAt.localeCompare(a.playedAt) || b.createdAt.localeCompare(a.createdAt));

/** The last one that says where the player was. */
export const latestSession = (sessions: Session[]): Session | null =>
  withWords(sessions).find((session) => !isUneventful(session)) ?? null;

/** The one line that helps most: what comes next, or else what happened. */
export function summarize({ nextStep, place, doing, accomplished, notes }: Session): string {
  if (nextStep) return `Next: ${toWords(nextStep)}`;
  return toWords(notes || [place, doing].filter(Boolean).join(': ') || accomplished || 'Hidden stopping point');
}

function howFar(entry: Entry, all: Entry[]): string | undefined {
  const { kind, stage, counter, steps, reminders } = entry;
  if (kind === 'discovery') {
    const needs = whatItNeeds(entry, all);
    const theory = lastTheory(entry);
    const parts = [stage && stages[stage], needs && `Needs: ${needs}`, theory && `Theory: ${toWords(theory)}`];
    return parts.filter(Boolean).join(' · ') || undefined;
  }
  if (counter.count !== null) {
    const next = nextReminder(reminders, counter.count);
    return `${describeCount(counter)}${next ? `, ${next.at - counter.count} more to reach ${next.at}` : ''}`;
  }
  const checklist = checklistOf(steps);
  return checklist ? describeChecklist(checklist) : undefined;
}

export function buildRecap(sessions: Session[], entries: Entry[], places: Place[] = []): Recap {
  const session = latestSession(sessions);
  const latest = withWords(sessions)[0] ?? null;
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
    list.map(
      (entry): RecapLine => ({
        id: entry.id,
        text: toWords(entry.text),
        ...(howFar(entry, entries) && { count: howFar(entry, entries) }),
        source: { kind: 'entry', id: entry.id },
        at: entry.createdAt,
      }),
    );

  if (latest !== session) fromSession('lately', 'Last time', latest?.notes ?? null, latest);
  fromSession('stopped', 'Where you stopped', session?.place ?? null);
  fromSession('next', 'Next', session?.nextStep ?? null);
  fromSession('notes', 'What happened', session?.notes ?? null);
  fromSession('doing', 'You were doing', session?.doing ?? null);
  add('todos', 'Still to do', fromEntries(todos));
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
  fromSession('accomplished', 'You got done', session?.accomplished ?? null);
  // Without a stopping point, the newest notes are the best reminder there is.
  if (!session) add('notes', 'Your latest notes', fromEntries(notes));
  return { session, latest, sections };
}
