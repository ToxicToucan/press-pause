/** Things in an order that can be moved, hidden and saved, such as the boxes of a page or its tabs. */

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
export const placeId = (list: readonly string[], id: string, spot: DropSpot) => placeIds(list, [id], spot);

/** The same for several, which then stand side by side in the order they are given. */
export function placeIds(list: readonly string[], ids: readonly string[], spot: DropSpot): string[] {
  const rest = list.filter((other) => !ids.includes(other));
  const at = rest.indexOf(spot.id);
  rest.splice(at < 0 ? rest.length : at + (spot.side === 'after' ? 1 : 0), 0, ...ids);
  return rest;
}

/** How far something moves out of the way. */
export type Shift = { x: number; y: number };

/**
 * Opens a gap where the held box would land and closes the one it left: how far each of the others
 * moves, and the held one to be in the gap. `frames` are the places without any of that.
 */
export function makeRoom(
  frames: readonly Frame[],
  id: string,
  spot: DropSpot,
  across = false,
): { others: Record<string, Shift>; held: Shift } {
  if (across) {
    const turn = ({ x, y }: Shift) => ({ x: y, y: x });
    const turned = frames.map((one) => ({ id: one.id, x: 0, y: one.x, width: 1, height: one.width }));
    const { others, held } = makeRoom(turned, id, spot);
    const back = Object.entries(others).map(([key, shift]) => [key, turn(shift)] as const);
    return { others: Object.fromEntries(back), held: turn(held) };
  }
  const held = frames.find((one) => one.id === id);
  const next = frames.find((one) => one.id === spot.id);
  if (!held || !next) return { others: {}, held: { x: 0, y: 0 } };
  const shares = (a: Frame, b: Frame) => a.x < b.x + b.width && b.x < a.x + a.width;
  const end = ({ y, height }: Frame) => y + height;
  const column = frames.filter((one) => shares(one, held)).sort((a, b) => a.y - b.y);
  const at = column.indexOf(held);
  const [before, after] = [column[at - 1], column[at + 1]];
  const gap = Math.max(0, after ? after.y - end(held) : before ? held.y - end(before) : 0);
  const room = held.height + gap;
  const shiftOf = (one: Frame) => {
    const leaves = shares(one, held) && one.y > held.y;
    const comes = shares(one, next) && (one === next ? spot.side === 'before' : one.y > next.y);
    return (comes ? room : 0) - (leaves ? room : 0);
  };
  const others: Record<string, Shift> = {};
  for (const one of frames) if (one !== held && shiftOf(one)) others[one.id] = { x: 0, y: shiftOf(one) };
  const top = next.y + shiftOf(next) + (spot.side === 'before' ? -room : next.height + gap);
  return { others, held: { x: next.x - held.x, y: top - held.y } };
}

/**
 * The same for cards in rows, which move on to the next place, also the first one of the next row.
 * Without `spot` the held card has left and the others close up. One from elsewhere makes them move on.
 */
export function makeCardRoom(
  frames: readonly Frame[],
  id: string,
  spot: DropSpot | null,
): Record<string, Shift> {
  const cards = [...frames].sort((a, b) => a.y - b.y || a.x - b.x);
  const ids = cards.map((card) => card.id);
  const next = spot ? placeId(ids, id, spot) : ids.filter((one) => one !== id);
  /** Where the one after the last would be. */
  const beyond = (): Shift => {
    const [last, before] = [...cards].reverse();
    if (cards[0].y === last.y) return { x: 2 * last.x - before.x, y: last.y };
    const right = cards.map(({ x }) => x).filter((x) => x > last.x);
    if (right.length > 0) return { x: Math.min(...right), y: last.y };
    const above = cards.filter(({ y }) => y < last.y).map(({ y }) => y);
    return { x: cards[0].x, y: 2 * last.y - Math.max(...above) };
  };
  const shifts: Record<string, Shift> = {};
  next.forEach((one, index) => {
    const card = cards.find((other) => other.id === one);
    if (!card || one === id) return;
    // With one card there is nothing to tell the distance from.
    const place = cards[index] ?? (cards.length > 1 ? beyond() : card);
    const [x, y] = [place.x - card.x, place.y - card.y];
    if (x || y) shifts[one] = { x, y };
  });
  return shifts;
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

/** How far a page has to move up to show a text box above the keys. A tall box keeps its start in sight. */
export function scrollToSee(
  box: { y: number; height: number },
  sight: { top: number; bottom: number },
): number {
  const hidden = box.y + box.height - sight.bottom;
  return Math.max(0, Math.min(hidden, box.y - sight.top));
}

/** Where something is from top to bottom, on the screen. */
type Span = { y: number; height: number };

/**
 * How far a page has to move so the line that is being said is in sight, with lines before and after it. Only
 * once it gets close to the end, or the page would move for every line. Nothing when the line `before` it was
 * out of sight, because then the player went to look at something else.
 */
export function scrollToFollow(
  line: Span,
  before: Span | null,
  sight: { top: number; bottom: number },
): number {
  if (before && (before.y + before.height <= sight.top || before.y >= sight.bottom)) return 0;
  const room = sight.bottom - sight.top;
  if (line.y >= sight.top && line.y + line.height <= sight.top + room * 0.75) return 0;
  // A line that is taller than the page starts at its top.
  const above = Math.max(0, Math.min(room * 0.25, room - line.height));
  return line.y - sight.top - above;
}
