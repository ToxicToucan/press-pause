/** The tabs on a game's page: their order, and which ones a game starts with. */

import { toParts, type Part } from '@/domain/basics/boxes';
import type { Entry } from '@/domain/journal/entry';
import { findGroupIds, groupOf } from '@/domain/journal/note-categories';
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

/** Genres that other tabs fit than the usual ones. */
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
 * Only what the player turned on or off. The rest depends on what is in them.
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
export const setTabOn = (choices: TabChoices, id: TabId, on: boolean): TabChoices => ({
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
export function toTabOrder(saved: string | null, own: readonly string[]): Part[] {
  const isNew = saved !== null && own.length > 0 && !saved.split(',').some((id) => own.includes(id));
  // Without one of them there, the first would follow Achievements, which may be anywhere.
  return toParts<string>(isNew ? `${saved},${own[0]}` : saved, [...tabIds, ...own]);
}

/** The tabs that fit a genre. They wait behind + Tabs until something is in them. */
export const tabsOfGenre = (genre: Genre | null): readonly TabId[] => (genre && byGenre[genre]) ?? usual;

/**
 * The tabs a game has before anything is in it: only Notes, or those of its layout. `saved` is such as
 * "person,notes,genre", where `genre` stands for what the genre has besides the usual ones.
 */
export function startsWith(genre: Genre | null, saved: string | null): TabId[] {
  if (saved === null) return ['notes'];
  const ofGenre = tabsOfGenre(genre);
  const listed = saved.split(',');
  const more = listed.includes('genre') ? ofGenre.filter((id) => !usual.includes(id)) : [];
  return [...new Set([...listed.filter((id) => isTab(id)), ...more])];
}

export type TabCounts = Record<TabId | 'misc', number>;

/** How many things are in each tab. */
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
 * The player's choice first, then anything with something in it, then what its layout starts with.
 * Notes is on until it is turned off, and so is Script for someone who `writesScripts`. Someone who did that while General was a tab beside it keeps General.
 */
export function isTabOn(
  id: TabId,
  genre: Genre | null,
  choices: TabChoices,
  counts: TabCounts,
  writesScripts = false,
  startingTabs: string | null = null,
): boolean {
  const starting = startsWith(genre, startingTabs);
  if (id === 'journal') return true;
  if (id === 'notes' && starting.includes(id))
    return choices.notes !== false || (choices.misc ?? counts.misc > 0);
  if (id === 'script') return writesScripts && choices.script !== false;
  return choices[id] ?? (counts[id] > 0 || starting.includes(id));
}

/** What a note can be filed as: the tabs that are on, and those that fit the genre and still wait for their first thing. */
export const canFileIn = (
  {
    genre,
    tabs: saved,
    startingTabs,
  }: { genre: Genre | null; tabs: string | null; startingTabs: string | null },
  on: readonly TabId[],
): TabId[] =>
  tabIds.filter(
    (id) =>
      on.includes(id) ||
      (startingTabs === null && toTabChoices(saved)[id] !== false && tabsOfGenre(genre).includes(id)),
  );
