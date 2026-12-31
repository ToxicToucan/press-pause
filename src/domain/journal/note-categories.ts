/** The categories of notes, such as Codes and Mysteries. A new one is an entry in the list. */

import type { OwnTab } from '@/domain/games/own-tab';

import { discoveryTypes, entryKinds, type DiscoveryType } from './entry-kinds';
import type { Entry } from './entry';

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

/** The category of a note without another one. It was called Misc, and is still `misc` where it is saved. */
export const general = 'General';

type Typed = Pick<Entry, 'kind' | 'discoveryType' | 'tabId'>;

export const groupOfType = (type: DiscoveryType | null): FindGroup | null =>
  findGroupIds.find((id) => (findGroups[id].types as readonly (DiscoveryType | null)[]).includes(type)) ??
  null;

/** Notes without a category, to-dos and anything in the player's own tab are in none. */
export const groupOf = ({ kind, discoveryType, tabId }: Typed): FindGroup | null =>
  kind === 'discovery' && !tabId ? groupOfType(discoveryType) : null;

const facts: readonly (DiscoveryType | null)[] = ['code', 'item', 'power'];
/** Open by what they are. The last three are from before notes had a category. */
const leads: readonly (DiscoveryType | null)[] = ['mystery', 'puzzle', 'obstacle', 'lockedDoor', 'path'];

type Lead = Pick<
  Entry,
  'kind' | 'discoveryType' | 'needsReturn' | 'doneAt' | 'stage' | 'needs' | 'clues' | 'discoveryIds'
>;

/** True for a note that leaves something open, or did. Only these can be solved. */
export function canSolve(entry: Lead): boolean {
  if (entry.kind !== 'discovery') return false;
  if (entry.doneAt || entry.needsReturn) return true;
  if (facts.includes(entry.discoveryType)) return false;
  // What it needs is written down, or linked from what was found.
  const needsSomething = entry.needs || entry.discoveryIds.length > 0;
  return Boolean(
    entry.stage || needsSomething || entry.clues.length > 0 || leads.includes(entry.discoveryType),
  );
}

/** Something to know, rather than something to solve, so it is no loose end. */
export const isFact = (entry: Lead): boolean => entry.kind === 'discovery' && !canSolve(entry);

/** True when it says something that a plain note has no room for. */
export const saysMore = (
  entry: Pick<Entry, 'stage' | 'needs' | 'solution' | 'needsReturn' | 'details' | 'clues' | 'discoveryIds'>,
): boolean =>
  Boolean(entry.stage || entry.needs || entry.solution || entry.needsReturn || entry.details) ||
  entry.clues.length > 0 ||
  entry.discoveryIds.length > 0;

/** What says where an entry is. */
export type Filing = Pick<Entry, 'kind' | 'discoveryType' | 'tabId'>;

/**
 * Where an entry can go from here, by name. A note takes the kind its category is saved as, and one
 * that goes back to General keeps everything written in it.
 */
export function filingsFor(
  entry: Entry,
  ownTabs: readonly { id: string; name: string }[],
): { label: string; filing: Filing }[] {
  if (entry.parentId) return [];
  const { kind, discoveryType, tabId } = entry;
  const mine = ownTabs
    .filter(({ id }) => id !== tabId)
    .map(({ id, name }) => ({ label: name, filing: { kind, discoveryType, tabId: id } }));
  if (kind === 'todo') {
    const journal = { label: 'Journal only', filing: { kind, discoveryType, tabId: null } };
    return [...(tabId ? [journal] : []), ...mine];
  }
  const group = groupOf(entry);
  const isPlain = !saysMore(entry) && !entry.doneAt && entry.hidden.length === 0;
  const plain = { kind: isPlain ? ('note' as const) : kind, discoveryType: null, tabId: null };
  return [
    ...(group || tabId ? [{ label: general, filing: plain }] : []),
    ...findGroupIds
      .filter((id) => id !== group)
      .map((id) => ({
        label: findGroups[id].plural,
        filing: { kind: 'discovery' as const, discoveryType: id, tabId: null },
      })),
    ...mine,
  ];
}

/** What kind of note it is, in the words of the tab it is in. */
export function nameOfKind(entry: Entry, tabs: OwnTab[]): string {
  if (entry.kind === 'todo') return entry.parentId ? 'Step' : entryKinds.todo;
  const own = tabs.find(({ id }) => id === entry.tabId);
  const group = groupOf(entry);
  if (own) return own.name;
  if (group) return findGroups[group].label;
  return entry.discoveryType ? discoveryTypes[entry.discoveryType] : entryKinds.note;
}
