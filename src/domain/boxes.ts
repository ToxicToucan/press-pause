/** The boxes on Home. Saved names never change. */
export const homeBoxes = {
  now: 'Now playing',
  pinned: 'Pinned',
  queue: 'Up next',
  games: 'More games',
  journal: 'Your journal',
} as const;

export type HomeBoxId = keyof typeof homeBoxes;

export type Part<T extends string = string> = { id: T; shown: boolean };

/**
 * Reads what `fromParts` wrote, such as "journal,status,-people". Names it doesn't know are
 * dropped. Parts added to the app since go after the part they follow by default, and `shows`
 * says whether they show.
 */
export function toParts<T extends string>(
  saved: string | null,
  every: readonly T[],
  shows: (id: T, listed: readonly Part<T>[]) => boolean = () => true,
): Part<T>[] {
  const list: Part<T>[] = [];
  for (const part of saved?.split(',') ?? []) {
    const id = part.replace(/^-/, '') as T;
    if (every.includes(id) && !list.some((other) => other.id === id)) {
      list.push({ id, shown: !part.startsWith('-') });
    }
  }
  const listed = [...list];
  for (const [index, id] of every.entries()) {
    if (listed.some((part) => part.id === id)) continue;
    const before = list.findIndex((part) => part.id === every[index - 1]);
    list.splice(before + 1, 0, { id, shown: shows(id, listed) });
  }
  return list;
}

export const fromParts = (list: readonly Part[]): string =>
  list.map(({ id, shown }) => (shown ? id : `-${id}`)).join(',');

export const toHomeBoxes = (saved: string | null) => toParts(saved, Object.keys(homeBoxes) as HomeBoxId[]);

export type BoxMove = 'top' | 'up' | 'down';

/** The moves that would change something for the player. Boxes that aren't on the page don't count. */
export function movesFor<T extends string>(id: T, visible: readonly T[]): { label: string; to: BoxMove }[] {
  const index = visible.indexOf(id);
  if (index < 0) return [];
  return [
    ...(index > 1 ? [{ label: 'Move to top', to: 'top' as const }] : []),
    ...(index > 0 ? [{ label: 'Move up', to: 'up' as const }] : []),
    ...(index < visible.length - 1 ? [{ label: 'Move down', to: 'down' as const }] : []),
  ];
}

/** Moves a box past the next one the player can see, not past one that is hidden or empty. */
export function moveBox<P extends Part>(
  list: readonly P[],
  id: P['id'],
  to: BoxMove,
  visible: readonly P['id'][],
): P[] {
  const index = visible.indexOf(id);
  const target = visible[to === 'top' ? 0 : to === 'up' ? index - 1 : index + 1];
  const moving = list.find((part) => part.id === id);
  if (index < 0 || !moving || target === undefined || target === id) return [...list];
  const rest = list.filter((part) => part !== moving);
  rest.splice(rest.findIndex((part) => part.id === target) + (to === 'down' ? 1 : 0), 0, moving);
  return rest;
}

export const setShown = <P extends Part>(list: readonly P[], id: P['id'], shown: boolean): P[] =>
  list.map((part) => (part.id === id ? { ...part, shown } : part));
