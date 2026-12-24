import { toParts, type Part } from './boxes';
import type { Entry } from './entry';
import { findGroupIds, groupOf } from './finds';
import type { Genre } from './game';

/** The tabs on a game's page, in the owner's order. The ones named like a find group hold those finds. */
export const tabs = {
  journal: 'Journal',
  /** One page to write on, with nothing to fill in. */
  notes: 'Notes',
  /** Discoveries filed nowhere yet. */
  misc: 'Misc',
  mystery: 'Mysteries',
  item: 'Items',
  place: 'Places',
  person: 'Characters',
  puzzle: 'Puzzles',
  code: 'Codes',
  power: 'Powers',
  /** The player's own goals. Off until there is one, because the strip on a closed iPhone Duo is full. */
  achievement: 'Achievements',
} as const;

export type TabId = keyof typeof tabs;

export const tabIds = Object.keys(tabs) as TabId[];

export const isTab = (id: string | undefined): id is TabId => Boolean(id && id in tabs);

const usual: readonly TabId[] = ['misc', 'mystery', 'item', 'place', 'person'];

/** Genres that start with other tabs than the usual ones. */
const byGenre: Partial<Record<Genre, readonly TabId[]>> = {
  action: [...usual, 'power'],
  adventure: [...usual, 'puzzle'],
  fighting: ['misc', 'item', 'person', 'power'],
  horror: [...usual, 'puzzle'],
  mystery: [...usual, 'code'],
  platformer: [...usual, 'power'],
  puzzle: [...usual, 'puzzle', 'code'],
  racing: ['misc', 'item', 'place'],
  rpg: [...usual, 'power'],
  scifi: [...usual, 'code'],
  sports: ['misc', 'item', 'person'],
};

/** Only what the player turned on or off. The genre decides the rest, so changing it can't undo a choice. */
export type TabChoices = Partial<Record<TabId, boolean>>;

/** Reads what `fromTabChoices` wrote, such as "code,-place". Names it doesn't know are dropped. */
export function toTabChoices(saved: string | null): TabChoices {
  const choices: TabChoices = {};
  for (const part of saved?.split(',') ?? []) {
    const id = part.replace(/^-/, '');
    if (isTab(id) && id !== 'journal') choices[id] = !part.startsWith('-');
  }
  return choices;
}

export const fromTabChoices = (choices: TabChoices): string | null =>
  tabIds
    .filter((id) => choices[id] !== undefined)
    .map((id) => (choices[id] ? id : `-${id}`))
    .join(',') || null;

/**
 * Every tab of a game in the order the player dragged them into, also the ones that are off, so they
 * come back where they were. New ones go where they would without a choice: the player's own at the end.
 */
export const toTabOrder = (saved: string | null, own: readonly string[]): Part[] =>
  toParts<string>(saved, [...tabIds, ...own]);

export type TabCounts = Record<TabId, number>;

export function countTabs(entries: Entry[], places: number, people: number, achievements: number): TabCounts {
  const finds = (group: ReturnType<typeof groupOf>) =>
    entries.filter(
      (entry) => entry.kind === 'discovery' && !entry.parentId && !entry.tabId && groupOf(entry) === group,
    ).length;
  return {
    journal: entries.length,
    notes: entries.filter(
      (entry) => entry.kind !== 'todo' && !entry.parentId && !entry.tabId && groupOf(entry) === null,
    ).length,
    misc: finds(null),
    place: places,
    person: people,
    achievement: achievements,
    ...(Object.fromEntries(findGroupIds.map((id) => [id, finds(id)])) as Record<
      (typeof findGroupIds)[number],
      number
    >),
  };
}

/**
 * The player's choice first, then anything with something in it, then what the genre starts with.
 * The notes page is on until it is turned off.
 */
export function isTabOn(id: TabId, genre: Genre | null, choices: TabChoices, counts: TabCounts): boolean {
  if (id === 'journal') return true;
  // Misc is a box in the Notes tab.
  if (id === 'misc') return false;
  if (id === 'notes') return choices.notes ?? true;
  const starting = (genre && byGenre[genre]) ?? usual;
  return choices[id] ?? (counts[id] > 0 || starting.includes(id));
}
