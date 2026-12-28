/**
 * How things stand in the bookcase on Home. This knows nothing about games, so it can hold other things
 * later. A box is drawn from flat views, one for each side in sight. All boxes that rest the same way
 * share the same few matrices, so a shelf costs nothing while it is still.
 */
import { placeId, type DropSpot, type Shift } from './boxes';
import type { Pose } from './shelf';

/** What the bookcase can look like. These are saved. */
export const shelfLooks = { shelves: 'Shelves', cozy: 'Cozy', simple: 'Simple' } as const;
export type ShelfLook = keyof typeof shelfLooks;
export const toShelfLook = (saved: string | null): ShelfLook =>
  saved !== null && Object.hasOwn(shelfLooks, saved) ? (saved as ShelfLook) : 'shelves';

export const sides = ['side', 'top', 'spine', 'front'] as const;
export type Side = (typeof sides)[number];

/** Column by column, as CSS and React Native both want it. */
export type Matrix = number[];

const rad = Math.PI / 180;

function times(a: Matrix, b: Matrix): Matrix {
  'worklet';
  const made: number[] = [];
  for (let column = 0; column < 16; column += 4)
    for (let row = 0; row < 4; row++)
      made.push(
        a[row] * b[column] +
          a[4 + row] * b[column + 1] +
          a[8 + row] * b[column + 2] +
          a[12 + row] * b[column + 3],
      );
  return made;
}
function turnX(degrees: number): Matrix {
  'worklet';
  const [c, s] = [Math.cos(degrees * rad), Math.sin(degrees * rad)];
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
}
function turnY(degrees: number): Matrix {
  'worklet';
  const [c, s] = [Math.cos(degrees * rad), Math.sin(degrees * rad)];
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}
function turnZ(degrees: number): Matrix {
  'worklet';
  const [c, s] = [Math.cos(degrees * rad), Math.sin(degrees * rad)];
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}
function move(x: number, y: number, z: number): Matrix {
  'worklet';
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
}

export type BoxSize = { width: number; height: number; depth: number };
export const boxSize = (width: number): BoxSize => ({
  width,
  height: Math.round((width * 75) / 56),
  depth: Math.round(width * 0.38),
});

/** How a box is held: turned to the side, rolled onto it, leaning, and tipped forward or back. */
export type Stance = { yaw: number; roll: number; lean: number; tip: number };

/** How each pose stands on its shelf. Never quite flat to the eye, so it is always a box. */
export const stances: Record<Pose, Stance> = {
  cover: { yaw: 20, roll: 0, lean: 0, tip: 0 },
  spine: { yaw: 84, roll: 0, lean: 0, tip: 0 },
  lying: { yaw: 90, roll: 90, lean: 0, tip: 0 },
};

/** The whole box, seen a little from above. It swings around a point near its top when it is carried. */
export function boxMatrix({ height }: BoxSize, { yaw, roll, lean, tip }: Stance): Matrix {
  'worklet';
  // Things further away look smaller, as if seen from 700 points.
  const eye = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / 700, 0, 0, 0, 1];
  const grip = -height * 0.38;
  const hangs = times(times(move(0, grip, 0), turnZ(lean)), move(0, -grip, 0));
  return times(times(times(eye, hangs), turnX(tip - 7)), times(turnZ(-roll), turnY(yaw)));
}

/** Where one side goes when it is laid over the middle of the box. */
export function sideMatrix(box: Matrix, side: Side, { width, height, depth }: BoxSize): Matrix {
  'worklet';
  if (side === 'front') return times(box, move(0, 0, depth / 2));
  if (side === 'top') return times(box, times(turnX(90), move(0, 0, height / 2)));
  return times(box, times(turnY(side === 'spine' ? -90 : 90), move(0, 0, width / 2)));
}

/** Whether a side faces the player. The way out of it is its third column, and the eye is in front. */
export function isSeen(matrix: Matrix): boolean {
  'worklet';
  // Where the plane of the side is, against the eye.
  const [nx, ny, nz] = [matrix[8], matrix[9], matrix[10]];
  const [x, y, z] = [matrix[12], matrix[13], matrix[14]];
  return nx * -x + ny * -y + nz * (700 - z) > 0;
}

export const sideSize = (side: Side, { width, height, depth }: BoxSize) =>
  side === 'front'
    ? { width, height }
    : side === 'top'
      ? { width, height: depth }
      : { width: depth, height };

/** The room a resting box takes, from left to right and from the board up. */
export function roomOf({ width, height, depth }: BoxSize, pose: Pose) {
  if (pose === 'lying') return { wide: height + 4, tall: depth };
  const { yaw } = stances[pose];
  return {
    wide: Math.round(width * Math.cos(yaw * rad) + depth * Math.sin(yaw * rad)),
    tall: height,
  };
}

/** How many lying ones make one stack. */
export const stackSize = 3;
/** Fewer than this need no dividers. */
export const leastDivided = 6;
const dividerWidth = 30;

export type Shelved = { id: string; pose: Pose; /** The section it belongs to. */ part?: string };

/** What takes a place on a shelf: a box, a stack of lying ones, or a divider with a name on it. */
export type Slot = {
  key: string;
  /** From the bottom up. Empty for a divider. */
  ids: string[];
  pose: Pose;
  divider?: string;
  at: number;
  wide: number;
  /** After it. */
  gap: number;
  /** Leans against the one before it, in Cozy. */
  leans?: boolean;
};
/** How far a book leans. */
export const leanDegrees = 6;
/** The middle of a box from the start of the shelf, and how many lie under it. */
export type Seat = { x: number; level: number };

export const unparted = (items: readonly Shelved[]) => items.map((item) => ({ ...item, part: undefined }));

/** Two or more of a kind get a section, in the order they first come. The rest share one at the end. */
export function inParts<T extends Shelved>(items: readonly T[], other = 'Other'): T[] {
  if (items.length < leastDivided) return items.map((item) => ({ ...item, part: undefined }));
  const many = new Map<string, number>();
  for (const { part } of items) if (part) many.set(part, (many.get(part) ?? 0) + 1);
  const names = [...many].filter(([, count]) => count > 1).map(([name]) => name);
  if (names.length === 0) return items.map((item) => ({ ...item, part: undefined }));
  return [
    ...names.flatMap((name) => items.filter(({ part }) => part === name)),
    ...items
      .filter(({ part }) => !part || !names.includes(part))
      .map((item) => ({ ...item, part: other })),
  ];
}

/**
 * Where everything on a shelf goes, so a list knows it without drawing any of it. In Cozy only the last
 * spine leans, and covers always stand straight, so it stays tidy.
 */
export function toSlots(items: readonly Shelved[], size: BoxSize, isCozy = false): { slots: Slot[]; end: number } {
  const slots: Slot[] = [];
  let at = 0;
  const add = (slot: Omit<Slot, 'at'>) => {
    slots.push({ ...slot, at });
    at += slot.wide + slot.gap;
  };
  items.forEach(({ id, pose, part }, index) => {
    const starts = part !== undefined && part !== items[index - 1]?.part;
    if (starts)
      add({ key: `part:${part}`, ids: [], pose: 'spine', divider: part, wide: dividerWidth, gap: 10 });
    const last = slots.at(-1);
    if (pose === 'lying' && last?.pose === 'lying' && last.ids.length < stackSize)
      return void last.ids.push(id);
    const next = items[index + 1];
    const leans = isCozy && !next && pose === 'spine' && last?.pose === 'spine' && !last.divider;
    if (leans) at += Math.round(size.height * Math.sin(leanDegrees * rad));
    const touches = pose === 'spine' && next?.pose === 'spine' && next.part === part;
    add({ key: id, ids: [id], pose, wide: roomOf(size, pose).wide, gap: touches ? 2 : 20, leans });
  });
  return { slots, end: at };
}

export function seatsOf(slots: readonly Slot[]): Map<string, Seat> {
  const seats = new Map<string, Seat>();
  for (const { ids, at, wide } of slots)
    ids.forEach((id, level) => seats.set(id, { x: at + wide / 2, level }));
  return seats;
}

export type Plan = {
  /** Beside which one it would go. */
  spot: DropSpot | null;
  /** How far the others move to make room. */
  shifts: Record<string, Shift>;
  /** Where it would stand. */
  seat: Seat;
};

type Planning = {
  /** In the order they are kept in, before sections. The held one can be among them. */
  items: readonly Shelved[];
  held: Shelved;
  size: BoxSize;
  divided: boolean;
  isCozy?: boolean;
};

const arranged = (items: readonly Shelved[], { size, divided, isCozy }: Planning) =>
  seatsOf(toSlots(divided ? inParts(items) : unparted(items), size, isCozy).slots);

const between = (before: Map<string, Seat>, after: Map<string, Seat>, held: string, depth: number) => {
  const shifts: Record<string, Shift> = {};
  for (const [id, from] of before) {
    const to = after.get(id);
    if (!to || id === held) continue;
    const by = { x: to.x - from.x, y: (from.level - to.level) * depth };
    if (by.x || by.y) shifts[id] = by;
  }
  return shifts;
};

/** What a drop at `x` along the shelf would do. With `lands`, the sort says where it goes instead. */
export function planDrop(planning: Planning, x: number, lands?: number): Plan {
  const { items, held, size } = planning;
  const others = items.filter(({ id }) => id !== held.id);
  const seats = arranged(others, planning);
  let next = others;
  let spot: DropSpot | null = null;
  if (lands !== undefined) {
    next = [...others.slice(0, lands), held, ...others.slice(lands)];
  } else if (others.length > 0) {
    const row = [...seats].filter(([, seat]) => seat.x < x);
    const before = row.at(-1)?.[0];
    spot = before ? { id: before, side: 'after' } : { id: [...seats][0][0], side: 'before' };
    const byId = new Map([...others, held].map((item) => [item.id, item]));
    next = placeId(
      others.map(({ id }) => id),
      held.id,
      spot,
    ).flatMap((id) => byId.get(id) ?? []);
  } else {
    next = [held];
  }
  const after = arranged(next, planning);
  return {
    spot,
    shifts: between(arranged(items, planning), after, held.id, size.depth),
    seat: after.get(held.id) ?? { x: 0, level: 0 },
  };
}

/** The others close up when it is held over another shelf. */
export function planLeave(planning: Planning): Record<string, Shift> {
  const { items, held, size } = planning;
  const others = items.filter(({ id }) => id !== held.id);
  return between(arranged(items, planning), arranged(others, planning), held.id, size.depth);
}

/** What the button on a shelf turns all of it to: the pose after the one they all have, or covers. */
export function nextPose(poses: readonly Pose[]): Pose {
  const [first] = poses;
  return first && poses.every((pose) => pose === first) ? turned[first] : 'cover';
}
/** What two taps turn a box to. */
export const turned: Record<Pose, Pose> = { cover: 'spine', spine: 'lying', lying: 'cover' };
/** The names of the button. */
export const posesOfShelf: Record<Pose, string> = { cover: 'Covers', spine: 'Spines', lying: 'Stacks' };

/**
 * How fast the page moves along while a box is held at its edge, in points for each step. The box has to
 * touch the edge, not only be near it, as with an icon on the Home Screen. Further out is faster.
 */
export function edgePull(box: { top: number; bottom: number }, page: { top: number; bottom: number }): number {
  const over = box.top < page.top ? box.top - page.top : box.bottom > page.bottom ? box.bottom - page.bottom : 0;
  if (over === 0) return 0;
  return Math.sign(over) * Math.min(12, 2 + Math.abs(over) / 7);
}
