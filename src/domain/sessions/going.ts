/** What you did and where you're going. Did is only ever added to. Going is one thing, and it changes. */

import { inOrder } from '@/domain/basics/order';
import type { Entry } from '@/domain/journal/entry';
import { ValidationError } from '@/domain/basics/errors';
import { toWords } from '@/domain/writing/markdown';
import { isBlankSession, type Session } from './session';

/**
 * What the player did is history, which is only added to. Where they are going is one thing that
 * changes: typed or a to-do, never both, and with neither they are going nowhere yet.
 */
export type GoingDetails = { text: string | null; todoId: string | null };

/** One that was said without a session. */
export type SavedGoing = GoingDetails & { id: string; createdAt: string };

export type Going = GoingDetails & {
  /** The to-do itself, unless it was deleted. */
  todo: Entry | null;
  /** In the session that said it, or on the page for updating. */
  source: { kind: 'session' | 'going'; id: string };
  at: string;
};

export const nowhere: GoingDetails = { text: null, todoId: null };

export const didLabel = 'What you did';
export const goingLabel = 'Where you were going';

const longest = 2_000;

/** Checks where the player was going. It is either words or a link to a to-do, and words win. */
export function parseGoing({ text, todoId }: GoingDetails): GoingDetails {
  const words = text?.trim() || null;
  if (words && Array.from(words).length > longest) {
    throw new ValidationError(`Keep each part under ${longest.toLocaleString('en')} characters.`);
  }
  return words ? { text: words, todoId: null } : { text: null, todoId };
}

export const isSameGoing = (one: GoingDetails, other: GoingDetails) =>
  (one.text?.trim() || null) === (other.text?.trim() || null) && one.todoId === other.todoId;

/** The ones with something written in them, newest first. Time alone says nothing about where you were. */
export const withWords = (sessions: Session[]) =>
  sessions
    .filter((session) => session.hidden.length > 0 || !isBlankSession(session))
    .sort((a, b) => inOrder(b.playedAt, a.playedAt) || inOrder(b.createdAt, a.createdAt));

/**
 * Where the player is going now: what they said last, in a session or between two. A session that says
 * nothing about it leaves it as it was. Null for nowhere, and for what is hidden or deleted.
 */
export function goingOf(sessions: Session[], goings: SavedGoing[], entries: Entry[]): Going | null {
  const session = withWords(sessions).find(
    ({ nextStep, nextTodoId, hidden }) => nextStep || nextTodoId || hidden.includes('nextStep'),
  );
  const newest = goings.reduce<SavedGoing | null>(
    (last, one) => (last && last.createdAt >= one.createdAt ? last : one),
    null,
  );
  const isBetween = newest && (!session || newest.createdAt >= session.createdAt);
  const said = isBetween
    ? { text: newest.text, todoId: newest.todoId }
    : { text: session?.nextStep ?? null, todoId: session?.nextTodoId ?? null };
  const todo = entries.find(({ id }) => id === said.todoId) ?? null;
  if (!said.text && !todo) return null;
  return {
    ...said,
    todo,
    source: isBetween ? { kind: 'going', id: newest.id } : { kind: 'session', id: session!.id },
    at: isBetween ? newest.createdAt : session!.playedAt,
  };
}

/** Its words as they read on a page. */
export const wordsOfGoing = ({ text, todo }: Pick<Going, 'text' | 'todo'>) =>
  toWords(todo?.text ?? text ?? '');

/** What a session said about where to go next, as typed or as the to-do is called now. */
export const nextOf = (
  { nextStep, nextTodoId }: Pick<Session, 'nextStep' | 'nextTodoId'>,
  entries: Entry[],
) => nextStep ?? entries.find(({ id }) => id === nextTodoId)?.text ?? null;

/** Few enough to see at a glance. */
const mostDone = 3;

/** To-dos the player was going to, and finished since `session`. They belong to what they did now. */
export function doneSince(
  session: Session | null,
  sessions: Session[],
  goings: SavedGoing[],
  entries: Entry[],
): Entry[] {
  const went = new Set([
    ...sessions.map(({ nextTodoId }) => nextTodoId),
    ...goings.map(({ todoId }) => todoId),
  ]);
  return entries
    .filter(({ id, kind, doneAt }) => kind === 'todo' && doneAt && went.has(id))
    .filter(({ doneAt }) => !session || doneAt! > session.createdAt)
    .sort((a, b) => inOrder(b.doneAt!, a.doneAt!))
    .slice(0, mostDone);
}
