/** What a note about a mystery can say: how far along it is, what it needs, clues and a theory. */

import { titleOf, toWords } from '@/domain/writing/markdown';

import type { Entry } from './entry';

/** How far along a discovery is. Without one it is just open. */
export const stages = {
  investigating: 'Looking into it',
  missing: 'Missing something',
  ready: 'Ready to try',
  aside: 'Set aside',
} as const;
export type Stage = keyof typeof stages;

export const toStage = (saved: string | null): Stage | null =>
  saved !== null && Object.hasOwn(stages, saved) ? (saved as Stage) : null;

/** What the player knows, saw, only thinks, or did without luck. They always look different, so a guess stays a guess. */
export const clueKinds = { fact: 'Fact', clue: 'Clue', theory: 'Theory', tried: 'Tried' } as const;
export type ClueKind = keyof typeof clueKinds;
export type Clue = { kind: ClueKind; text: string };

/**
 * Reads the clues of a mystery as the database keeps them. What can't be read is left out, so one bad clue
 * never keeps the note from opening.
 */
export function toClues(saved: string): Clue[] {
  try {
    const list: unknown = JSON.parse(saved);
    if (!Array.isArray(list)) return [];
    return list.flatMap((item: Partial<Clue> | null) =>
      typeof item?.text === 'string' && typeof item.kind === 'string' && Object.hasOwn(clueKinds, item.kind)
        ? [{ kind: item.kind, text: item.text }]
        : [],
    );
  } catch {
    return [];
  }
}

export const describeClue = ({ kind, text }: Clue) => `${clueKinds[kind]}: ${text}`;

type Needy = Pick<Entry, 'kind' | 'needs' | 'discoveryIds'>;

/** What a discovery needs, in the player's words and by the items linked to it. */
export function whatItNeeds({ kind, needs, discoveryIds }: Needy, all: Entry[]): string | null {
  if (kind !== 'discovery') return null;
  const items = all.filter(({ id }) => discoveryIds.includes(id)).map(({ text }) => titleOf(text));
  return [needs && toWords(needs), ...items].filter(Boolean).join(', ') || null;
}

/** The discoveries an item was linked to. */
export const usedFor = ({ id }: Pick<Entry, 'id'>, all: Entry[]): Entry[] =>
  all.filter(({ kind, discoveryIds }) => kind === 'discovery' && discoveryIds.includes(id));

/** The newest guess, which helps most when coming back. */
export const lastTheory = ({ clues }: Pick<Entry, 'clues'>): string | null =>
  clues.filter(({ kind }) => kind === 'theory').at(-1)?.text ?? null;
