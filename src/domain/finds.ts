import type { DiscoveryType, Entry } from './entry';

/**
 * The sections a discovery can be filed in. Saved values are the discovery's own type, so moving
 * one keeps everything else about it. To add a section, add its type to `discoveryTypes` and a line here.
 */
export const findGroups = {
  code: { label: 'Code', plural: 'Codes', types: ['code'] },
  item: { label: 'Item', plural: 'Items', types: ['item', 'keyItem', 'treasure'] },
  mystery: { label: 'Mystery', plural: 'Mysteries', types: ['mystery'] },
  power: { label: 'Power', plural: 'Powers', types: ['power'] },
  puzzle: { label: 'Puzzle', plural: 'Puzzles', types: ['puzzle'] },
} as const satisfies Record<string, { label: string; plural: string; types: readonly DiscoveryType[] }>;

export type FindGroup = keyof typeof findGroups;

export const findGroupIds = Object.keys(findGroups) as FindGroup[];

export const isFindGroup = (id: string | undefined): id is FindGroup => Boolean(id && id in findGroups);

type Typed = Pick<Entry, 'kind' | 'discoveryType' | 'tabId'>;

export const groupOfType = (type: DiscoveryType | null): FindGroup | null =>
  findGroupIds.find((id) => (findGroups[id].types as readonly (DiscoveryType | null)[]).includes(type)) ??
  null;

/** Unsorted discoveries, notes, to-dos and anything in the player's own tab are in none. */
export const groupOf = ({ kind, discoveryType, tabId }: Typed): FindGroup | null =>
  kind === 'discovery' && !tabId ? groupOfType(discoveryType) : null;

const facts: readonly (DiscoveryType | null)[] = ['code', 'item', 'power'];

/** Something the player has, rather than something to solve. It has no box to tick and is no loose end. */
export const isFact = (entry: Pick<Entry, 'kind' | 'discoveryType' | 'needsReturn' | 'doneAt'>): boolean =>
  entry.kind === 'discovery' && facts.includes(entry.discoveryType) && !entry.needsReturn && !entry.doneAt;
