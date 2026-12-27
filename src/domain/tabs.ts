import { toParts, type Part } from './boxes';
import type { Entry } from './entry';
import { findGroupIds, groupOf } from './finds';
import type { Genre } from './game';

/** The tabs on a game's page, in the owner's order. The ones named like a find group hold those finds. */
export const tabs = {
  journal: 'Journal',
  /** A page to write on, and under it General, with the notes in no other category. */
  notes: 'Notes',
  /** A script for a video. Only for someone who turned scripts on in Options. */
  script: 'Script',
  mystery: 'Mysteries',
  item: 'Items',
  /** Its maps, and under them its places. */
  place: 'Maps',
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

const usual: readonly TabId[] = ['mystery', 'item', 'place', 'person'];

/** Genres that start with other tabs than the usual ones. */
const byGenre: Partial<Record<Genre, readonly TabId[]>> = {
  action: [...usual, 'power'],
  adventure: [...usual, 'puzzle'],
  fighting: ['item', 'person', 'power'],
  horror: [...usual, 'puzzle'],
  mystery: [...usual, 'code'],
  platformer: [...usual, 'power'],
  puzzle: [...usual, 'puzzle', 'code'],
  racing: ['item', 'place'],
  rpg: [...usual, 'power'],
  scifi: [...usual, 'code'],
  sports: ['item', 'person'],
};

/**
 * Only what the player turned on or off. The genre decides the rest, so changing it can't undo a choice.
 * General was a tab of its own once, and is part of Notes now.
 */
export type TabChoices = Partial<Record<TabId | 'misc', boolean>>;

/** Reads what `fromTabChoices` wrote, such as "code,-place". Names it doesn't know are dropped. */
export function toTabChoices(saved: string | null): TabChoices {
  const choices: TabChoices = {};
  for (const part of saved?.split(',') ?? []) {
    const id = part.replace(/^-/, '');
    if (id === 'misc' || (isTab(id) && id !== 'journal')) choices[id] = !part.startsWith('-');
  }
  return choices;
}

export const fromTabChoices = (choices: TabChoices): string | null =>
  ([...tabIds, 'misc'] as const)
    .filter((id) => choices[id] !== undefined)
    .map((id) => (choices[id] ? id : `-${id}`))
    .join(',') || null;

/** Turns a tab on or off. Turning Notes off is about General as well. */
export const turnTab = (choices: TabChoices, id: TabId, on: boolean): TabChoices => ({
  ...choices,
  [id]: on,
  ...(id === 'notes' && { misc: on }),
});

/** A saved link or shortcut may still ask for General, as `misc`. */
export const tabFor = (asked: string | undefined) => (asked === 'misc' ? 'notes' : asked);

/**
 * Every tab of a game in the order the player dragged them into, also the ones that are off, so they
 * come back where they were. New ones go where they would without a choice: the player's own at the end.
 */
export const toTabOrder = (saved: string | null, own: readonly string[]): Part[] =>
  toParts<string>(saved, [...tabIds, ...own]);

export type TabCounts = Record<TabId | 'misc', number>;

export function countTabs(
  entries: Entry[],
  mapsAndPlaces: number,
  people: number,
  achievements: number,
  scriptParts = 0,
): TabCounts {
  const finds = (group: ReturnType<typeof groupOf>) =>
    entries.filter(
      (entry) => entry.kind === 'discovery' && !entry.parentId && !entry.tabId && groupOf(entry) === group,
    ).length;
  return {
    journal: entries.length,
    notes: entries.filter(
      (entry) => entry.kind !== 'todo' && !entry.parentId && !entry.tabId && groupOf(entry) === null,
    ).length,
    /** From before notes had a category, for `isTabOn`. */
    misc: finds(null),
    place: mapsAndPlaces,
    person: people,
    achievement: achievements,
    script: scriptParts,
    ...(Object.fromEntries(findGroupIds.map((id) => [id, finds(id)])) as Record<
      (typeof findGroupIds)[number],
      number
    >),
  };
}

/**
 * The player's choice first, then anything with something in it, then what the genre starts with.
 * Notes is on until it is turned off, and so is Script for someone who `writesScripts`. Someone who did that while General was a tab beside it keeps General.
 */
export function isTabOn(
  id: TabId,
  genre: Genre | null,
  choices: TabChoices,
  counts: TabCounts,
  writesScripts = false,
): boolean {
  if (id === 'journal') return true;
  if (id === 'notes') return choices.notes !== false || (choices.misc ?? counts.misc > 0);
  if (id === 'script') return writesScripts && choices.script !== false;
  const starting = (genre && byGenre[genre]) ?? usual;
  return choices[id] ?? (counts[id] > 0 || starting.includes(id));
}
