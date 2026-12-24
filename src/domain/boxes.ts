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

export type Frame = { id: string; x: number; y: number; width: number; height: number };
/** Next to which box something would land. */
export type DropSpot = { id: string; side: 'before' | 'after' };

/**
 * Where a box lands when the finger lets go here: beside the nearest one in the column under it.
 * `across` is for a single row, where only left and right count.
 */
export function dropSpot(
  others: readonly Frame[],
  finger: { x: number; y: number },
  across = false,
): DropSpot | null {
  if (across) {
    const turned = others.map(({ id, x, width }) => ({ id, x: 0, y: x, width: 0, height: width }));
    return dropSpot(turned, { x: 0, y: finger.x });
  }
  const below = others.filter(({ x, width }) => finger.x >= x && finger.x <= x + width);
  const away = ({ y, height }: Frame) => Math.max(y - finger.y, finger.y - (y + height), 0);
  const [near] = (below.length > 0 ? below : [...others]).sort((a, b) => away(a) - away(b));
  return near ? { id: near.id, side: finger.y < near.y + near.height / 2 ? 'before' : 'after' } : null;
}

/** Where a card lands among others in rows, or in a list when they are far wider than high. */
export function cardSpot(others: readonly Frame[], finger: { x: number; y: number }): DropSpot | null {
  const gap = (at: number, from: number, size: number) => Math.max(from - at, at - (from + size), 0);
  const down = ({ y, height }: Frame) => gap(finger.y, y, height);
  const across = ({ x, width }: Frame) => gap(finger.x, x, width);
  const [near] = [...others].sort((a, b) => down(a) - down(b) || across(a) - across(b));
  if (!near) return null;
  const isRow = near.width > near.height * 1.5;
  const isFirst = isRow ? finger.y < near.y + near.height / 2 : finger.x < near.x + near.width / 2;
  return { id: near.id, side: isFirst ? 'before' : 'after' };
}

/** The same for a list of IDs. One that isn't in it yet goes in. */
export function placeId(list: readonly string[], id: string, spot: DropSpot): string[] {
  const rest = list.filter((other) => other !== id);
  const at = rest.indexOf(spot.id);
  rest.splice(at < 0 ? rest.length : at + (spot.side === 'after' ? 1 : 0), 0, id);
  return rest;
}

/** Puts a box next to another one. The same list comes back when nothing would change. */
export function placeBox<P extends Part>(list: P[], id: string, { id: next, side }: DropSpot): P[] {
  const moving = list.find((part) => part.id === id);
  const rest = list.filter((part) => part !== moving);
  const at = rest.findIndex((part) => part.id === next);
  if (!moving || at < 0) return list;
  rest.splice(at + (side === 'after' ? 1 : 0), 0, moving);
  return rest.every((part, index) => part === list[index]) ? list : rest;
}

export const setShown = <P extends Part>(list: readonly P[], id: P['id'], shown: boolean): P[] =>
  list.map((part) => (part.id === id ? { ...part, shown } : part));
