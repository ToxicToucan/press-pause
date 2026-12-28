/**
 * How games stand in the bookcase. A box that rests is drawn from flat views, one for each side
 * in sight, and all boxes that stand the same way share the same few matrices. So a shelf costs
 * nothing while it is still, and scrolling moves pictures that are already there.
 */
export const boxPoses = ['cover', 'spine', 'lying'] as const;
export type BoxPose = (typeof boxPoses)[number];
export type Side = 'front' | 'spine' | 'top';

/** Column by column, as CSS and React Native both want it. */
export type Matrix = number[];

/** How many lying games make one stack. */
export const stackSize = 3;

const rad = Math.PI / 180;
const times = (a: Matrix, b: Matrix): Matrix =>
  Array.from({ length: 16 }, (_, i) => {
    const column = Math.floor(i / 4) * 4;
    const row = i % 4;
    return a[row] * b[column] + a[4 + row] * b[column + 1] + a[8 + row] * b[column + 2] + a[12 + row] * b[column + 3];
  });
const still: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const turnX = (degrees: number): Matrix => {
  const [c, s] = [Math.cos(degrees * rad), Math.sin(degrees * rad)];
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
};
const turnY = (degrees: number): Matrix => {
  const [c, s] = [Math.cos(degrees * rad), Math.sin(degrees * rad)];
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
};
const turnZ = (degrees: number): Matrix => {
  const [c, s] = [Math.cos(degrees * rad), Math.sin(degrees * rad)];
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
};
const forward = (by: number): Matrix => [...still.slice(0, 14), by, 1];
/** Things further away look smaller. */
const eye = (distance: number): Matrix => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / distance, 0, 0, 0, 1];

export type BoxSize = { width: number; height: number; depth: number };
export const boxSize = (width: number): BoxSize => ({
  width,
  height: Math.round((width * 75) / 56),
  depth: Math.round(width * 0.37),
});

/** How far a box is turned to the side, and rolled onto it. */
export const turns: Record<BoxPose, { yaw: number; roll: number }> = {
  cover: { yaw: 20, roll: 0 },
  spine: { yaw: 84, roll: 0 },
  lying: { yaw: 90, roll: 90 },
};

/** Each side in sight, with its size and where it goes when it is laid over the middle of the box. */
export function sidesOf(
  { width, height, depth }: BoxSize,
  { yaw, roll }: { yaw: number; roll: number },
): { side: Side; width: number; height: number; matrix: Matrix }[] {
  const box = times(times(eye(700), turnX(-7)), times(turnZ(-roll), turnY(yaw)));
  const all = [
    { side: 'front', width, height, matrix: times(box, forward(depth / 2)) },
    { side: 'spine', width: depth, height, matrix: times(box, times(turnY(-90), forward(width / 2))) },
    { side: 'top', width, height: depth, matrix: times(box, times(turnX(90), forward(height / 2))) },
  ] as const;
  // The way out of a side is its third column. One that points away can't be seen.
  return all.filter(({ matrix }) => matrix[10] > 0.02);
}

/** The room a box takes from left to right, and from the board up. */
export function roomOf({ width, height, depth }: BoxSize, pose: BoxPose) {
  if (pose === 'lying') return { wide: height + 6, tall: depth };
  const { yaw } = turns[pose];
  return {
    wide: Math.round(width * Math.abs(Math.cos(yaw * rad)) + depth * Math.abs(Math.sin(yaw * rad))),
    tall: height,
  };
}

export type Slot<Item> = { key: string; items: Item[]; pose: BoxPose; at: number; wide: number };

/** Where everything on a shelf goes, so a list knows it without drawing any of it. */
export function toSlots<Item extends { id: string }>(
  items: Item[],
  poseOf: (item: Item) => BoxPose,
  size: BoxSize,
): Slot<Item>[] {
  const slots: Slot<Item>[] = [];
  let at = 0;
  for (const item of items) {
    const pose = poseOf(item);
    const last = slots.at(-1);
    if (pose === 'lying' && last?.pose === 'lying' && last.items.length < stackSize) {
      last.items.push(item);
      continue;
    }
    const wide = roomOf(size, pose).wide + (pose === 'spine' ? 3 : 20);
    slots.push({ key: item.id, items: [item], pose, at, wide });
    at += wide;
  }
  return slots;
}
