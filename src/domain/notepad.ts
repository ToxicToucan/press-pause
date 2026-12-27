import type { Entry } from './entry';
import { findGroupIds, findGroups, groupOf } from './finds';
import type { Game, PlayState } from './game';
import type { GameMap } from './map';
import { linksIn, sameName, titleOf } from './markdown';
import type { OwnTab } from './own-tab';
import type { Person } from './person';
import { pathSeparator, placePath, placeTree, type Place } from './place';
import type { ScriptPart } from './script';
import { isTab, tabs, type TabId } from './tabs';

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

/** As in the app: pinned first, then the newest, and what is finished at the end. */
const inOrder = (a: Entry, b: Entry) =>
  Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt)) ||
  Number(b.pinned) - Number(a.pinned) ||
  b.createdAt.localeCompare(a.createdAt) ||
  a.id.localeCompare(b.id);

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
    ...more,
  });
  const top = entries.filter(({ parentId }) => !parentId).sort(inOrder);
  const inFolder = (id: string) =>
    top
      .filter((entry) => folderOf(entry, own) === id)
      .map((entry) =>
        page({ kind: 'entry', id: entry.id }, titleOf(entry.text), { isDone: Boolean(entry.doneAt) }),
      );
  const pagesOf = (id: string): TreePage[] => {
    if (id === 'notes') return [page({ kind: 'notes', id: gameId }, gameNotes), ...inFolder(id)];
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
    return inFolder(id);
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
      (b.lastPlayedAt ?? '').localeCompare(a.lastPlayedAt ?? '') ||
      a.title.localeCompare(b.title),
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
      .map(({ id, name }) => {
        const path = placePath(id, places)!;
        const others = path === name ? [] : [path, path.replaceAll(pathSeparator, ' > ')];
        return { kind: 'place' as const, id, name, about: 'Place', others };
      }),
    // The oldest wins a name, so a link keeps going where it went.
    ...entries
      .filter(({ parentId, hidden }) => !parentId && !hidden.includes('text'))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .map((entry) => ({
        kind: 'entry' as const,
        id: entry.id,
        name: titleOf(entry.text),
        about: aboutEntry(entry),
        others: [],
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
