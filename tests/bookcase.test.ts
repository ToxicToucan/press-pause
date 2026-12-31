import {
  backMatrix,
  boxMatrix,
  boxSize,
  edgePull,
  groupInSections,
  isSeen,
  laidFlat,
  landingForce,
  nextPose,
  planDrop,
  planLeave,
  seatsOf,
  sideMatrix,
  sides,
  stances,
  toShelfLook,
  toSlots,
  upClose,
  type Shelved,
} from '@/domain/shelves/bookcase';

const size = boxSize(90);
const shelf = (...words: string[]): Shelved[] =>
  words.map((word) => {
    const [id, pose = 'cover', part] = word.split(':');
    return { id, pose: pose as Shelved['pose'], part };
  });
const seen = (pose: Shelved['pose']) => {
  const box = boxMatrix(size, stances[pose]);
  return sides.filter((side) => isSeen(sideMatrix(box, side, size)));
};

it('shows the right sides of a box in each pose', () => {
  expect(seen('cover')).toEqual(['top', 'spine', 'front']);
  expect(seen('spine')).toEqual(expect.arrayContaining(['top', 'spine']));
  expect(seen('lying')).toContain('spine');
  expect(seen('lying')).not.toContain('top');
});

it('stacks lying boxes by three and keeps everything apart', () => {
  const { slots, end } = toSlots(shelf('a', 'b:lying', 'c:lying', 'd:lying', 'e:lying', 'f:spine'), size);
  expect(slots.map(({ ids }) => ids.join(''))).toEqual(['a', 'bcd', 'e', 'f']);
  slots.forEach((slot, index) => {
    const next = slots[index + 1]?.at ?? end;
    expect(next).toBe(slot.at + slot.wide + slot.gap);
  });
  expect(seatsOf(slots).get('d')?.level).toBe(2);
});

it('makes sections of two or more, only on a shelf with enough on it', () => {
  const few = shelf('a:cover:RPG', 'b:cover:RPG');
  expect(toSlots(groupInSections(few), size).slots.some(({ divider }) => divider)).toBe(false);
  const many = shelf('a:cover:RPG', 'b:cover:Puzzle', 'c:cover:RPG', 'd', 'e:cover:Puzzle', 'f:cover:Racing');
  expect(
    groupInSections(many)
      .map(({ id }) => id)
      .join(''),
  ).toBe('acbedf');
  const { slots } = toSlots(groupInSections(many), size);
  expect(slots.flatMap(({ divider }) => divider ?? [])).toEqual(['RPG', 'Puzzle', 'Other']);
});

it('opens a gap where the held one would stand, and closes the one it left', () => {
  const items = shelf('a', 'b', 'c');
  const [a, b, c] = ['a', 'b', 'c'].map((id) => seatsOf(toSlots(items, size).slots).get(id)?.x ?? 0);
  const planning = { items, held: [items[0]], size, divided: false };
  const far = planDrop(planning, c + 30);
  expect(far.spot).toEqual({ id: 'c', side: 'after' });
  expect(far.seats[0].x).toBe(c);
  expect(far.shifts).toEqual({ b: { x: a - b, y: 0 }, c: { x: b - c, y: 0 } });
  // Over its own place nothing moves.
  expect(planDrop(planning, a).shifts).toEqual({});
  expect(planLeave(planning)).toEqual(far.shifts);
  // Onto an empty shelf.
  const [held] = shelf('new');
  expect(planDrop({ items: [], held: [held], size, divided: false }, 300)).toMatchObject({
    spot: null,
    shifts: {},
  });
});

it('puts a lying one on a stack', () => {
  const items = shelf('a:lying', 'b:lying');
  const [held] = shelf('new:lying');
  const planning = { items, held: [held], size, divided: false };
  expect(planDrop(planning, 100)).toMatchObject({ seats: [{ level: 2 }], shifts: {}, apart: false });
  // Put in front, it goes under them.
  expect(planDrop(planning, 0)).toMatchObject({
    seats: [{ level: 0 }],
    shifts: { a: { x: 0, y: -size.depth } },
  });
});

it('starts a new stack to the right of the last one, and keeps it there', () => {
  const items = shelf('a:lying', 'b:lying');
  const plan = planDrop({ items, held: [items[1]], size, divided: false }, 1000);
  expect(plan).toMatchObject({ apart: true, spot: { id: 'a', side: 'after' }, seats: [{ level: 0 }] });
  const stands = toSlots([items[0], { ...items[1], apart: true }], size).slots;
  expect(stands.map(({ ids }) => ids.join(''))).toEqual(['a', 'b']);
  expect(seatsOf(stands).get('b')?.x).toBe(plan.seats[0].x);
  // Next to a box that stands it needs no place of its own.
  expect(planDrop({ items: shelf('a'), held: [items[1]], size, divided: false }, 1000).apart).toBe(false);
});

it('puts several side by side, wherever they came from', () => {
  const items = shelf('a', 'b', 'c');
  const held = [items[2], ...shelf('new')];
  const plan = planDrop({ items, held, size, divided: false }, 0);
  const after = seatsOf(toSlots([items[2], held[1], items[0], items[1]], size).slots);
  expect(plan.spot).toEqual({ id: 'a', side: 'before' });
  expect(plan.seats).toEqual([after.get('c'), after.get('new')]);
  // The ones in the hand never move aside for themselves.
  expect(Object.keys(plan.shifts).sort()).toEqual(['a', 'b']);
});

it('shows only the back up close, flat and the right way around', () => {
  const box = boxMatrix(size, upClose);
  expect(sides.filter((side) => isSeen(sideMatrix(box, side, size)))).toEqual([]);
  const back = backMatrix(box, size, { width: size.width, height: size.height });
  expect(isSeen(back)).toBe(true);
  // Not turned or tipped, so letters read as they should.
  expect(back[0]).toBeCloseTo(1);
  expect(back[5]).toBeCloseTo(1);
  expect([back[1], back[2], back[4], back[6]].every((part) => Math.abs(part) < 1e-9)).toBe(true);
  // A corner of it is drawn at the same spot without the depth.
  const corner = ([a, , , , , e, , , , , , , x, y, , far]: number[]) => [
    (a * 40 + x) / far,
    (e * 60 + y) / far,
  ];
  const flat = laidFlat(back);
  expect(corner(flat)[0]).toBeCloseTo(corner(back)[0]);
  expect(corner(flat)[1]).toBeCloseTo(corner(back)[1]);
});

it('turns a whole shelf the way its button says', () => {
  expect(nextPose(['cover', 'cover'])).toBe('spine');
  expect(nextPose(['spine'])).toBe('lying');
  expect(nextPose(['lying'])).toBe('cover');
  expect(nextPose(['cover', 'spine'])).toBe('cover');
});

it('moves the page only once the box touches its edge', () => {
  const page = { start: 100, end: 700 };
  expect(edgePull({ start: 101, end: 220 }, page)).toBe(0);
  expect(edgePull({ start: 95, end: 215 }, page)).toBeLessThan(0);
  expect(edgePull({ start: 40, end: 160 }, page)).toBeLessThan(edgePull({ start: 95, end: 215 }, page));
  expect(edgePull({ start: 600, end: 720 }, page)).toBeGreaterThan(0);
});

it('lands a little harder when it was let go in a hurry, and never too hard', () => {
  expect(landingForce(0, 0)).toBe(0.7);
  expect(landingForce(0, 60)).toBeLessThan(1);
  expect(landingForce(900, 60)).toBeGreaterThan(1);
  expect(landingForce(9000, 900)).toBe(1.4);
});

it('gives everyone the one lively bookcase, unless they chose none', () => {
  expect([null, 'shelves', 'cozy', 'simple'].map(toShelfLook)).toEqual([
    'shelves',
    'shelves',
    'shelves',
    'simple',
  ]);
});
