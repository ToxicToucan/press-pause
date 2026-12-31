/** The journal as folders and pages, for Notepad mode. */

import { inOrder, inTitleOrder } from '@/domain/basics/order';
import { placeId, type DropSpot } from '@/domain/basics/boxes';
import type { Entry } from '@/domain/journal/entry';
import { filingsFor, findGroupIds, findGroups, groupOf, type Filing } from '@/domain/journal/note-categories';
import type { Game, PlayState } from '@/domain/games/game';
import { moveBy } from '@/domain/games/library';
import type { GameMap } from '@/domain/maps/map';
import type { OwnTab } from '@/domain/games/own-tab';
import type { Person } from '@/domain/world/person';
import { isInside, pathSeparator, placePath, placeTree, type Place } from '@/domain/world/place';
import { isTab, tabs, type TabId } from '@/domain/games/tabs';

import { linksIn, sameName, titleOf } from './markdown';
import type { ScriptPart } from './script';

/**
 * Notepad mode shows the same journal as folders and pages. A game is a folder, its tabs are the folders
 * in it, and a note is a page. Nothing is kept twice: every page here is a row the app shows as well.
 */
export type PageKind =
  | 'entry'
  | 'person'
  | 'place'
  | 'map'
  /** The free page of a game. Its id is the game's. */
  | 'notes'
  /** A note without a game. */
  | 'thought'
  /** One part of a game's script. */
  | 'script';

export type PageRef = { kind: PageKind; id: string };

export type TreePage = PageRef & {
  title: string;
  /** How far in it is, for a room in a castle. */
  depth: number;
  isDone: boolean;
  /** Pages can only trade places with others of the same rank: pinned ones, the rest, and finished ones. */
  rank: number;
};

/** `id` is a tab's, or `todo`. */
export type Folder = { id: string; label: string; pages: TreePage[] };

/** What the free page of a game is called. Only the mode itself is called Notepad. */
export const gameNotes = 'Game notes';

export const samePage = (a: PageRef | null, b: PageRef | null) => a?.kind === b?.kind && a?.id === b?.id;

export const pageKey = ({ kind, id }: PageRef) => `${kind}/${id}`;

export function toPageRef(saved: string | null | undefined): PageRef | null {
  const [kind, id] = saved?.split('/') ?? [];
  const known: readonly string[] = ['entry', 'person', 'place', 'map', 'notes', 'thought', 'script'];
  return id && known.includes(kind) ? { kind: kind as PageKind, id } : null;
}

/** Everything of one game that has a page. Hidden parts are out of it already. */
export type Records = { entries: Entry[]; people: Person[]; places: Place[]; maps: GameMap[] };

/** The folder an entry is in. Each one is in a single folder, as a file would be. */
export function folderOf(entry: Pick<Entry, 'kind' | 'discoveryType' | 'tabId'>, own: OwnTab[]): string {
  if (own.some(({ id }) => id === entry.tabId)) return entry.tabId!;
  if (entry.kind === 'todo') return 'todo';
  return groupOf({ ...entry, tabId: null }) ?? 'notes';
}

/** What a folder is called: the tab it is, or To-dos. */
export function folderLabel(id: string, own: OwnTab[]): string {
  if (id === 'todo') return 'To-dos';
  return isTab(id) ? tabs[id] : (own.find((tab) => tab.id === id)?.name ?? tabs.notes);
}

/** What is pinned stays at the top, and what is finished at the end, wherever it is dropped. */
const rankOf = ({ doneAt, pinned }: Entry) => (doneAt ? 2 : 0) + (pinned ? 0 : 1);

/** As in the app: new ones first, and then the order the player gave them. */
const asInApp = (a: Entry, b: Entry) =>
  rankOf(a) - rankOf(b) ||
  a.position - b.position ||
  inOrder(b.createdAt, a.createdAt) ||
  inOrder(a.id, b.id);

/**
 * The folders of a game, in the order of its tabs. `shown` are the ids of the tabs that are on. One that is
 * off still has its folder while there is something in it, or those notes could not be found here.
 */
export function foldersOf(
  gameId: string,
  { entries, people, places, maps }: Records,
  order: string[],
  shown: string[],
  own: OwnTab[],
  /** The parts of its script. */
  parts: ScriptPart[] = [],
): Folder[] {
  const page = (ref: PageRef, title: string, more: Partial<TreePage> = {}): TreePage => ({
    ...ref,
    title,
    depth: 0,
    isDone: false,
    rank: 0,
    ...more,
  });
  const top = entries.filter(({ parentId }) => !parentId).sort(asInApp);
  const entriesOf = (id: string) =>
    top
      .filter((entry) => folderOf(entry, own) === id)
      .map((entry) =>
        page({ kind: 'entry', id: entry.id }, titleOf(entry.text), {
          isDone: Boolean(entry.doneAt),
          rank: rankOf(entry),
        }),
      );
  const pagesOf = (id: string): TreePage[] => {
    if (id === 'notes') return [page({ kind: 'notes', id: gameId }, gameNotes), ...entriesOf(id)];
    if (id === 'person') return people.map(({ id: one, name }) => page({ kind: 'person', id: one }, name));
    if (id === 'script') return parts.map(({ id: one, title }) => page({ kind: 'script', id: one }, title));
    if (id === 'place') {
      return [
        ...maps.map(({ id: one, name }) => page({ kind: 'map', id: one }, name)),
        ...placeTree(places).map(({ place, depth }) =>
          page({ kind: 'place', id: place.id }, place.name, { depth }),
        ),
      ];
    }
    return entriesOf(id);
  };
  const skipped: readonly string[] = ['journal', 'achievement'] satisfies TabId[];
  const folders = order
    .filter((id) => !skipped.includes(id))
    .map((id): Folder => ({ id, label: folderLabel(id, own), pages: pagesOf(id) }))
    .filter(({ id, pages }) => shown.includes(id) || pages.length > (id === 'notes' ? 1 : 0));
  // The Journal tab holds a bit of everything. Here its to-dos are a folder of their own.
  const at = folders.findIndex(({ id }) => id === 'notes') + 1;
  const todos = { id: 'todo', label: folderLabel('todo', own), pages: pagesOf('todo') };
  return [...folders.slice(0, at), todos, ...folders.slice(at)];
}

const shelves: PlayState[] = ['playing', 'started', 'onHold', 'notStarted', 'beaten', 'dropped'];

/** What is being played comes first, and then what was played last. */
export const inShelfOrder = (games: Game[]): Game[] =>
  [...games].sort(
    (a, b) =>
      shelves.indexOf(a.playState) - shelves.indexOf(b.playState) ||
      inOrder(b.lastPlayedAt ?? '', a.lastPlayedAt ?? '') ||
      inTitleOrder(a.title, b.title),
  );

/** Something a [[link]] can go to. */
export type Target = PageRef & {
  name: string;
  /** What it is, in a word, for picking one. */
  about: string;
  /** Other names that find it. */
  others: string[];
};

const aboutEntry = (entry: Entry) => {
  const group = groupOf(entry);
  return entry.kind === 'todo' ? 'To-do' : group ? findGroups[group].label : 'Note';
};

/** Everything in a game that can be linked to. What has a hidden name is left out: a link would tell on it. */
export function targetsOf({ entries, people, places }: Omit<Records, 'maps'>): Target[] {
  return [
    ...people
      .filter(({ hidden }) => !hidden.includes('name'))
      .map(({ id, kind, name, officialName, aliases }) => ({
        kind: 'person' as const,
        id,
        name,
        about: kind === 'group' ? 'Group' : 'Character',
        others: [officialName, ...aliases].filter((other) => other !== null),
      })),
    ...places
      .filter(({ hidden }) => !hidden.includes('name'))
      .map(({ id, name, aliases }) => {
        const path = placePath(id, places)!;
        const paths = path === name ? [] : [path, path.replaceAll(pathSeparator, ' > ')];
        const others = [...paths, ...aliases];
        return { kind: 'place' as const, id, name, about: 'Place', others };
      }),
    // The oldest wins a name, so a link keeps going where it went.
    ...entries
      .filter(({ parentId, hidden }) => !parentId && !hidden.includes('text'))
      .sort((a, b) => inOrder(a.createdAt, b.createdAt) || inOrder(a.id, b.id))
      .map((entry) => ({
        kind: 'entry' as const,
        id: entry.id,
        name: titleOf(entry.text),
        about: aboutEntry(entry),
        others: entry.aliases,
      })),
  ];
}

/** Finds what a name in a link means. A thing's own name comes before another name of something else. */
export function findTarget(targets: Target[], name: string): Target | null {
  const wanted = sameName(name);
  return (
    targets.find((target) => sameName(target.name) === wanted) ??
    targets.find(({ others }) => others.some((other) => sameName(other) === wanted)) ??
    null
  );
}

/** What fits a link while its name is typed: names that start with it, then names with it inside. */
export function suggest(targets: Target[], typed: string, most = 4): Target[] {
  const wanted = sameName(typed);
  const rank = ({ name, others }: Target) => {
    const names = [name, ...others].map(sameName);
    if (names.some((one) => one.startsWith(wanted))) return 0;
    if (names.some((one) => one.includes(` ${wanted}`))) return 1;
    return names.some((one) => one.includes(wanted)) ? 2 : 3;
  };
  return targets
    .filter(({ name }) => name)
    .map((target) => ({ target, at: rank(target) }))
    .filter(({ at }) => at < 3)
    .sort((a, b) => a.at - b.at)
    .slice(0, most)
    .map(({ target }) => target);
}

/** The pages with a link to this one in them. */
export function linkedFrom(
  page: PageRef,
  records: Omit<Records, 'maps'>,
  notes: string,
  parts: ScriptPart[] = [],
): Target[] {
  const targets = targetsOf(records);
  const pointsHere = (...texts: (string | null)[]) =>
    texts.some(
      (text) =>
        text !== null &&
        linksIn(text).some((name) => {
          const found = findTarget(targets, name);
          return found !== null && samePage(found, page);
        }),
    );
  const from = new Set([
    ...records.entries
      .filter(({ text, details, needs, solution, clues }) =>
        pointsHere(text, details, needs, solution, ...clues.map((clue) => clue.text)),
      )
      .map(({ id, parentId }) => parentId ?? id),
    ...records.people
      .filter(({ notes: words, description }) => pointsHere(words, description))
      .map(({ id }) => id),
    ...records.places.filter(({ notes: words }) => pointsHere(words)).map(({ id }) => id),
  ]);
  from.delete(page.id);
  const found = [
    ...targets.filter(({ id }) => from.has(id)),
    ...parts
      .filter(({ text }) => pointsHere(text))
      .map(({ id, title }) => ({ kind: 'script' as const, id, name: title, about: 'Script', others: [] })),
  ];
  return page.kind !== 'notes' && pointsHere(notes)
    ? [{ kind: 'notes', id: '', name: gameNotes, about: 'Page', others: [] }, ...found]
    : found;
}

/** The folders a new note can be made in from here. Characters and places have a form of their own. */
export const isNoteFolder = (id: string) =>
  id === 'notes' || id === 'todo' || !isTab(id) || (findGroupIds as string[]).includes(id);

/** A line in the folders. */
export type TreeLine = {
  /** Tells it from every other line. */
  key: string;
  /** Null for what has no game yet. */
  gameId: string | null;
  /** The folder it is, or the one it is in. Null for a game. */
  folder: string | null;
  /** Null for a folder, a game, and the line that adds something. */
  page: TreePage | null;
  /** It comes after the pages of its folder, such as "+ Note". */
  isLast?: boolean;
};

/** The line of a folder in a game. */
export const inGame = (gameId: string, folder: string) => `${gameId}/${folder}`;
/** The line of a page in that folder. */
export const inFolder = (folder: string, page: PageRef) => `${folder}/${pageKey(page)}`;

/** What letting go would do. */
export type Landing = {
  /** The line that lights up, because it would go in there. */
  into: string | null;
  /** Where a gap opens for it. */
  gap: DropSpot | null;
} & (
  | { does: 'arrange'; order: string[]; filing?: Filing }
  | { does: 'orderParts'; order: string[] }
  /** Gives a note without a game its game. */
  | { does: 'giveGame'; gameId: string; folder: string }
  | { does: 'putInside'; placeId: string | null }
);

/** The game that lines belong to, for finding out what can go where. */
export type Around = Pick<Records, 'entries' | 'places'> & { folders: Folder[]; own: OwnTab[] };

/** How an entry is filed in that folder, or null when it can't be there. */
const filingInto = (entry: Entry, folder: string, own: OwnTab[]): Filing | null =>
  filingsFor(entry, own).find(({ filing }) => folderOf(filing, own) === folder)?.filing ?? null;

/**
 * What happens when something from the folders is let go at another line of them, and null when nothing
 * would. `around` is the game that line belongs to, as long as it is unfolded.
 */
export function landingAt(
  held: TreeLine,
  over: TreeLine,
  side: DropSpot['side'],
  around: Around | null,
): Landing | null {
  const { page, gameId } = held;
  if (!page || held.key === over.key) return null;
  if (page.kind === 'thought') {
    if (over.gameId === null) return null;
    const folder = over.folder ?? 'notes';
    if (!isNoteFolder(folder)) return null;
    const into = over.folder === null ? over.key : inGame(over.gameId, folder);
    return { does: 'giveGame', gameId: over.gameId, folder, into, gap: null };
  }
  if (!around || gameId === null || over.gameId !== gameId || over.folder === null) return null;
  const { folder } = over;
  const into = inGame(gameId, folder);
  const pages = around.folders.find(({ id }) => id === folder)?.pages ?? [];
  /** The ids in there with this one where the finger is. */
  const placed = (kind: PageKind) => {
    const ids = pages.filter((one) => one.kind === kind).map(({ id }) => id);
    const rest = ids.filter((id) => id !== page.id);
    if (over.isLast) return [...rest, page.id];
    if (over.page?.kind !== kind) return [page.id, ...rest];
    return placeId(ids, page.id, { id: over.page.id, side });
  };
  /** After the page before it, or else after what comes first in the folder. */
  const gapIn = (order: string[], kind: PageKind): DropSpot => {
    const before = order[order.indexOf(page.id) - 1];
    const fixed = pages.findLast((one) => one.kind !== kind);
    const last = before === undefined ? fixed : { kind, id: before };
    return { id: last ? inFolder(into, last) : into, side: 'after' };
  };

  if (page.kind === 'script') {
    if (folder !== 'script') return null;
    const order = placed('script');
    return { does: 'orderParts', order, into: null, gap: gapIn(order, 'script') };
  }
  if (page.kind === 'place') {
    if (folder !== 'place' || (over.page && over.page.kind !== 'place')) return null;
    const { places } = around;
    const target = over.page?.id ?? null;
    const place = places.find(({ id }) => id === page.id);
    if (!place || place.parentId === target || isInside(target, page.id, places)) return null;
    const hasTwin = places.some(
      (one) => one.parentId === target && sameName(one.name) === sameName(place.name),
    );
    if (hasTwin) return null;
    return { does: 'putInside', placeId: target, into: over.page ? over.key : into, gap: null };
  }
  const entry = around.entries.find(({ id }) => id === page.id);
  if (page.kind !== 'entry' || !entry) return null;
  const isHome = folder === held.folder;
  const filing = isHome ? undefined : filingInto(entry, folder, around.own);
  if (filing === null) return null;
  const ranks = new Map([...pages, page].map(({ id, rank }) => [id, rank]));
  const order = placed('entry').sort((a, b) => ranks.get(a)! - ranks.get(b)!);
  return { does: 'arrange', order, filing, into: isHome ? null : into, gap: gapIn(order, 'entry') };
}

/** Up and down one place, for those who don't drag. Only what changes something. */
export function movesOf(pages: TreePage[], page: PageRef): { label: string; order: string[] }[] {
  const at = pages.findIndex((one) => samePage(one, page));
  const order = pages.filter(({ kind }) => kind === page.kind).map(({ id }) => id);
  return ([-1, 1] as const).flatMap((by) => {
    const next = pages[at + by];
    if (!next || next.kind !== page.kind || next.rank !== pages[at].rank) return [];
    return [{ label: by < 0 ? 'Move up' : 'Move down', order: moveBy(order, page.id, by) }];
  });
}
