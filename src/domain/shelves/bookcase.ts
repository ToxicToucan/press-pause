/**
 * How things stand in the bookcase on Home. This knows nothing about games, so it can hold other things
 * later. A box is drawn from flat views, one for each side in sight. All boxes that rest the same way
 * share the same few matrices, so a shelf costs nothing while it is still.
 */
import { placeIds, type DropSpot, type Shift } from '@/domain/basics/boxes';
import type { Pose } from './shelf';

/** What the bookcase can look like. These are saved. */
export const shelfLooks = { shelves: 'Bookcase', simple: 'No bookcase' } as const;
export type ShelfLook = keyof typeof shelfLooks;
/** Older journals may still say `cozy`, which is how the bookcase is for everyone now. */
export const toShelfLook = (saved: string | null): ShelfLook =>
  saved !== null && Object.hasOwn(shelfLooks, saved) ? (saved as ShelfLook) : 'shelves';

export const sides = ['side', 'top', 'spine', 'front'] as const;
export type Side = (typeof sides)[number];

/** Column by column, as CSS and React Native both want it. */
export type Matrix = number[];

const rad = Math.PI / 180;

/**
 * Puts two movements after each other into one. A movement is 16 numbers, four columns of four, which is
 * how the phone wants them. The one on the right happens first.
 */
export function times(a: Matrix, b: Matrix): Matrix {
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
export function turnX(degrees: number): Matrix {
  'worklet';
  const [c, s] = [Math.cos(degrees * rad), Math.sin(degrees * rad)];
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
}
export function turnY(degrees: number): Matrix {
  'worklet';
  const [c, s] = [Math.cos(degrees * rad), Math.sin(degrees * rad)];
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}
export function turnZ(degrees: number): Matrix {
  'worklet';
  const [c, s] = [Math.cos(degrees * rad), Math.sin(degrees * rad)];
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}
export function move(x: number, y: number, z: number): Matrix {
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

/** Things further away look smaller, as if seen from this many points. */
const eyeAt = 700;

/**
 * The whole box, seen a little from above. It swings around a point near its top when it is carried. One
 * that is laid out so many times as large is seen from as much further away, and looks the same.
 */
export function boxMatrix({ height }: BoxSize, { yaw, roll, lean, tip }: Stance, zoom = 1): Matrix {
  'worklet';
  const eye = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / (eyeAt * zoom), 0, 0, 0, 1];
  const grip = -height * 0.38;
  const hangs = times(times(move(0, grip, 0), turnZ(lean)), move(0, -grip, 0));
  return times(times(times(eye, hangs), turnX(tip - 7)), times(turnZ(-roll), turnY(yaw)));
}

/** Where one side goes when it is laid over the middle of the box. */
export function sideMatrix(
  box: Matrix,
  side: Side | 'back' | 'bottom',
  { width, height, depth }: BoxSize,
): Matrix {
  'worklet';
  if (side === 'back') return times(box, times(turnY(180), move(0, 0, depth / 2)));
  if (side === 'front') return times(box, move(0, 0, depth / 2));
  if (side === 'bottom') return times(box, times(turnX(-90), move(0, 0, height / 2)));
  if (side === 'top') return times(box, times(turnX(90), move(0, 0, height / 2)));
  return times(box, times(turnY(side === 'spine' ? -90 : 90), move(0, 0, width / 2)));
}

/** A box held up close, with its back to the player and nothing of its other sides in sight. */
export const upClose: Stance = { yaw: 180, roll: 0, lean: 0, tip: 7 };
/** How much larger the back looks then than it is, because it is nearer than the middle of the box. */
export const closeUpScale = ({ depth }: BoxSize) => 1 / (1 - depth / 2 / eyeAt);

/** The back, for a view that is laid out as large as it will be seen, so its letters stay sharp. */
export function backMatrix(box: Matrix, size: BoxSize, page: { width: number; height: number }): Matrix {
  'worklet';
  const [x, y] = [size.width / page.width, size.height / page.height];
  return sideMatrix(box, 'back', size).map((value, at) => (at < 4 ? value * x : at < 8 ? value * y : value));
}

/**
 * The same picture for something that already looks straight at the player, without any depth. iOS reads
 * out what is on a flat page, and passed over it behind a perspective.
 */
export function laidFlat(matrix: Matrix): Matrix {
  'worklet';
  const far = matrix[15];
  return [
    matrix[0] / far,
    0,
    0,
    0,
    0,
    matrix[5] / far,
    0,
    0,
    0,
    0,
    1,
    0,
    matrix[12] / far,
    matrix[13] / far,
    matrix[14] / far,
    1,
  ];
}

/** Whether a side faces the player. The way out of it is its third column, and the eye is in front. */
export function isSeen(matrix: Matrix, zoom = 1): boolean {
  'worklet';
  // Where the plane of the side is, against the eye.
  const [nx, ny, nz] = [matrix[8], matrix[9], matrix[10]];
  const [x, y, z] = [matrix[12], matrix[13], matrix[14]];
  return nx * -x + ny * -y + nz * (eyeAt * zoom - z) > 0;
}

/** How far the front swings open around the spine, like the lid of a case. */
const lidOpens = 148;
/** The front of a box as a lid, open from 0 to 1, or the inside of it. */
export function lidMatrix(box: Matrix, { width, depth }: BoxSize, open: number, isInside: boolean): Matrix {
  'worklet';
  const lid = times(
    times(box, move(-width / 2, 0, depth / 2)),
    times(turnY(-lidOpens * open), move(width / 2, 0, 0)),
  );
  return isInside ? times(lid, turnY(180)) : lid;
}

/** Where a point of a flat view is seen, from the middle of the box. */
function seenAt(m: Matrix, x: number, y: number) {
  'worklet';
  const far = m[3] * x + m[7] * y + m[15];
  return { x: (m[0] * x + m[4] * y + m[12]) / far, y: (m[1] * x + m[5] * y + m[13]) / far };
}
/** The room a view takes on the screen, for a finger. */
export function roomSeen(m: Matrix, width: number, height: number) {
  const corners = [-1, 1].flatMap((a) => [-1, 1].map((b) => seenAt(m, (a * width) / 2, (b * height) / 2)));
  const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

export const sideSize = (side: Side, { width, height, depth }: BoxSize) =>
  side === 'front' ? { width, height } : side === 'top' ? { width, height: depth } : { width: depth, height };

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
const stackSize = 3;
/** How much longer than the one under it a lying box can be. */
const overhang = 6;
/** Fewer than this need no dividers. */
const leastDivided = 6;
const dividerWidth = 30;

export type Shelved = {
  id: string;
  pose: Pose;
  /** The section it belongs to. */
  part?: string;
  /** Lies beside the stack before it, and starts one of its own. */
  apart?: boolean;
  /** Where it isn't as large as the others. */
  size?: BoxSize;
};

/** What takes a place on a shelf: a box, a stack of lying ones, or a divider with a name on it. */
export type Slot = {
  key: string;
  /** From the bottom up. Empty for a divider. */
  ids: string[];
  /** How high each of them lies above the board. */
  ups: number[];
  pose: Pose;
  divider?: string;
  at: number;
  wide: number;
  /** After it. */
  gap: number;
  /** Leans against the one before it. */
  leans?: boolean;
};
/** How far a book leans. */
export const leanDegrees = 6;
/** The middle of a box from the start of the shelf, how many lie under it, and how high they are together. */
export type Seat = { x: number; level: number; up: number };

export const withoutSections = (items: readonly Shelved[]) =>
  items.map((item) => ({ ...item, part: undefined }));

/** Two or more of a kind get a section, in the order they first come. The rest share one at the end. */
export function groupInSections<T extends Shelved>(items: readonly T[], other = 'Other'): T[] {
  if (items.length < leastDivided) return items.map((item) => ({ ...item, part: undefined }));
  const many = new Map<string, number>();
  for (const { part } of items) if (part) many.set(part, (many.get(part) ?? 0) + 1);
  const names = [...many].filter(([, count]) => count > 1).map(([name]) => name);
  if (names.length === 0) return items.map((item) => ({ ...item, part: undefined }));
  return [
    ...names.flatMap((name) => items.filter(({ part }) => part === name)),
    ...items.filter(({ part }) => !part || !names.includes(part)).map((item) => ({ ...item, part: other })),
  ];
}

/**
 * Where everything on a shelf goes, so a list knows it without drawing any of it. Only the last
 * spine leans, and covers always stand straight, so it stays tidy. A large box never lies on a smaller one.
 */
export function toSlots(items: readonly Shelved[], size: BoxSize): { slots: Slot[]; end: number } {
  const slots: Slot[] = [];
  let at = 0;
  const add = (slot: Omit<Slot, 'at'>) => {
    slots.push({ ...slot, at });
    at += slot.wide + slot.gap;
  };
  /** The box on top of the last stack. */
  let top = size;
  items.forEach(({ id, pose, part, apart, size: own = size }, index) => {
    const starts = part !== undefined && part !== items[index - 1]?.part;
    if (starts)
      add({
        key: `part:${part}`,
        ids: [],
        ups: [],
        pose: 'spine',
        divider: part,
        wide: dividerWidth,
        gap: 10,
      });
    const last = slots.at(-1);
    const fits = last?.pose === 'lying' && last.ids.length < stackSize && own.height <= top.height + overhang;
    if (pose === 'lying' && !apart && last && fits) {
      last.ups.push(last.ups[last.ups.length - 1] + top.depth);
      last.ids.push(id);
      top = own;
      return;
    }
    const next = items[index + 1];
    const leans = !next && pose === 'spine' && last?.pose === 'spine' && !last.divider;
    if (leans) at += Math.round(own.height * Math.sin(leanDegrees * rad));
    const touches = pose === 'spine' && next?.pose === 'spine' && next.part === part;
    add({ key: id, ids: [id], ups: [0], pose, wide: roomOf(own, pose).wide, gap: touches ? 2 : 20, leans });
    top = own;
  });
  return { slots, end: at };
}

/** Where every game stands: how far along the shelf, and at which height in its pile. */
export function seatsOf(slots: readonly Slot[]): Map<string, Seat> {
  const seats = new Map<string, Seat>();
  for (const { ids, ups, at, wide } of slots)
    ids.forEach((id, level) => seats.set(id, { x: at + wide / 2, level, up: ups[level] }));
  return seats;
}

export type Plan = {
  /** Beside which one it would go. */
  spot: DropSpot | null;
  /** How far the others move to make room. */
  shifts: Record<string, Shift>;
  /** Where each of them would stand, in the order they are held in. */
  seats: Seat[];
  /** Beside the last stack, where it starts one of its own. */
  apart: boolean;
};

type Planning = {
  /** In the order they are kept in, before sections. The held ones can be among them. */
  items: readonly Shelved[];
  /** Everything in the hand, in the order it will stand in. */
  held: readonly Shelved[];
  /** Of one that says nothing about its own. */
  size: BoxSize;
  divided: boolean;
};

const arranged = (items: readonly Shelved[], { size, divided }: Planning) =>
  seatsOf(toSlots(divided ? groupInSections(items) : withoutSections(items), size).slots);

/**
 * How far each game moved between two orders. What stayed where it was isn't in the answer, so only what
 * moved is animated.
 */
const between = (before: Map<string, Seat>, after: Map<string, Seat>) => {
  const shifts: Record<string, Shift> = {};
  for (const [id, from] of before) {
    const to = after.get(id);
    if (!to) continue;
    const by = { x: to.x - from.x, y: from.up - to.up };
    if (by.x || by.y) shifts[id] = by;
  }
  return shifts;
};

const without = (items: readonly Shelved[], held: readonly Shelved[]) =>
  items.filter(({ id }) => !held.some((one) => one.id === id));

/** What a drop at `x` along the shelf would do. */
export function planDrop(planning: Planning, x: number): Plan {
  const { items, size } = planning;
  const others = without(items, planning.held);
  const seats = arranged(others, planning);
  const before = [...seats].filter(([, seat]) => seat.x < x).at(-1);
  // Past the side of a stack it goes beside it. Several at once always make stacks where they can.
  const beside =
    planning.held.length === 1 &&
    planning.held[0].pose === 'lying' &&
    before !== undefined &&
    x > before[1].x + (others.find(({ id }) => id === before[0])?.size ?? size).height / 2 &&
    others.some(({ id, pose }) => id === before[0] && pose === 'lying');
  const held = planning.held.map((one) => ({ ...one, apart: beside }));
  let next: Shelved[] = held;
  let spot: DropSpot | null = null;
  if (others.length > 0) {
    spot = before ? { id: before[0], side: 'after' } : { id: [...seats][0][0], side: 'before' };
    const byId = new Map([...others, ...held].map((item) => [item.id, item]));
    next = placeIds(
      others.map(({ id }) => id),
      held.map(({ id }) => id),
      spot,
    ).flatMap((id) => byId.get(id) ?? []);
  }
  const after = arranged(next, planning);
  const stays = new Map([...arranged(items, planning)].filter(([id]) => seats.has(id)));
  return {
    spot,
    shifts: between(stays, after),
    seats: held.map(({ id }) => after.get(id) ?? { x: 0, level: 0, up: 0 }),
    apart: beside,
  };
}

/** The others close up when some are held over another shelf. */
export function planLeave(planning: Planning): Record<string, Shift> {
  const { items, held } = planning;
  return between(arranged(items, planning), arranged(without(items, held), planning));
}

/** What the button on a shelf turns all of it to: the pose after the one they all have, or covers. */
export function nextPose(poses: readonly Pose[]): Pose {
  const [first] = poses;
  return first && poses.every((pose) => pose === first) ? turned[first] : 'cover';
}
/** What a box turns to next. */
export const turned: Record<Pose, Pose> = { cover: 'spine', spine: 'lying', lying: 'cover' };
/** So many steps on, or back when it is less than 0. */
export function stepPose(pose: Pose, steps: number): Pose {
  let now = pose;
  for (let left = ((steps % 3) + 3) % 3; left > 0; left--) now = turned[now];
  return now;
}
/** The names of the button. */
export const posesOfShelf: Record<Pose, string> = { cover: 'Covers', spine: 'Spines', lying: 'Stacks' };

/**
 * How fast the page, or a shelf to the side, moves along while a box is held at its edge, in points for each step. The box has to
 * touch the edge, not only be near it, as with an icon on the Home Screen. Further out is faster.
 */
export function edgePull(box: { start: number; end: number }, page: { start: number; end: number }): number {
  const over = box.start < page.start ? box.start - page.start : box.end > page.end ? box.end - page.end : 0;
  if (over === 0) return 0;
  return Math.sign(over) * Math.min(12, 2 + Math.abs(over) / 7);
}

/**
 * How hard a box lands, from the speed of the finger as it let go, in points a second, and how far it still
 * had to go. 0.7 for one that was put down gently, and never more than 1.4.
 */
export const landingForce = (speed: number, distance: number): number =>
  Math.min(1.4, 0.7 + speed / 1800 + distance / 260);
