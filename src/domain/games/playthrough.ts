/** The rules for playing a game more than once. */

import { ValidationError } from '@/domain/basics/errors';
import type { PlayState } from './game';

/** Saved values. Labels can change, these can't. */
export const runKinds = {
  first: 'First playthrough',
  replay: 'Replay',
  newGamePlus: 'New Game+',
  modded: 'Modded',
  challenge: 'Challenge',
} as const;
export type RunKind = keyof typeof runKinds;

/** What a player can say about a playthrough. */
export type RunDetails = {
  kind: RunKind;
  /** The player's own name for it, such as "No deaths". */
  name: string | null;
};

/** One time through a game. Everything in the journal belongs to one, and the pages show the current one. */
export type Run = RunDetails & {
  id: string;
  gameId: string;
  isCurrent: boolean;
  startedAt: string;
  playState: PlayState;
  /** Everything timed or written down for this one alone. */
  playMinutes: number;
};

const longestName = 60;

/** Checks the name of a playthrough. It may be empty, because "New Game+" says enough by itself. */
export function parseRun({ kind, name }: RunDetails): RunDetails {
  const text = name?.trim() || null;
  if (text && Array.from(text).length > longestName) {
    throw new ValidationError(`Keep the name under ${longestName} characters.`);
  }
  return { kind, name: text };
}

/** Its name, or its kind. A number tells apart two that would read the same. `runs` is oldest first. */
export function runTitle(
  run: Pick<Run, 'id' | keyof RunDetails>,
  runs: Pick<Run, 'id' | keyof RunDetails>[],
) {
  const plain = (one: RunDetails) => one.name ?? runKinds[one.kind];
  const alike = runs.filter((other) => plain(other) === plain(run));
  const number = alike.findIndex(({ id }) => id === run.id) + 1;
  return number > 1 ? `${plain(run)} ${number}` : plain(run);
}
