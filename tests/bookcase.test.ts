import {
  boxMatrix,
  boxSize,
  edgePull,
  inParts,
  isSeen,
  nextPose,
  planDrop,
  planLeave,
  seatsOf,
  sideMatrix,
  sides,
  stances,
  toSlots,
  type Shelved,
} from '@/domain/bookcase';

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
  expect(toSlots(inParts(few), size).slots.some(({ divider }) => divider)).toBe(false);
  const many = shelf('a:cover:RPG', 'b:cover:Puzzle', 'c:cover:RPG', 'd', 'e:cover:Puzzle', 'f:cover:Racing');
  expect(inParts(many).map(({ id }) => id).join('')).toBe('acbedf');
  const { slots } = toSlots(inParts(many), size);
  expect(slots.flatMap(({ divider }) => divider ?? [])).toEqual(['RPG', 'Puzzle', 'Other']);
});

it('opens a gap where the held one would stand, and closes the one it left', () => {
  const items = shelf('a', 'b', 'c');
  const [a, b, c] = ['a', 'b', 'c'].map((id) => seatsOf(toSlots(items, size).slots).get(id)?.x ?? 0);
  const planning = { items, held: items[0], size, divided: false };
  const far = planDrop(planning, c + 30);
  expect(far.spot).toEqual({ id: 'c', side: 'after' });
  expect(far.seat.x).toBe(c);
  expect(far.shifts).toEqual({ b: { x: a - b, y: 0 }, c: { x: b - c, y: 0 } });
  // Over its own place nothing moves.
  expect(planDrop(planning, a).shifts).toEqual({});
  expect(planLeave(planning)).toEqual(far.shifts);
  // Onto an empty shelf, and where the sort says.
  const [held] = shelf('new');
  expect(planDrop({ items: [], held, size, divided: false }, 300)).toMatchObject({ spot: null, shifts: {} });
  const sorted = planDrop({ items, held, size, divided: false }, 0, 3);
  expect(sorted).toMatchObject({ spot: null, shifts: {} });
  expect(sorted.seat.x).toBeGreaterThan(c);
});

it('puts a lying one on a stack', () => {
  const items = shelf('a:lying', 'b:lying');
  const [held] = shelf('new:lying');
  const planning = { items, held, size, divided: false };
  expect(planDrop(planning, 1000)).toMatchObject({ seat: { level: 2 }, shifts: {} });
  // Put in front, it goes under them.
  expect(planDrop(planning, 0)).toMatchObject({ seat: { level: 0 }, shifts: { a: { x: 0, y: -size.depth } } });
});

it('turns a whole shelf the way its button says', () => {
  expect(nextPose(['cover', 'cover'])).toBe('spine');
  expect(nextPose(['spine'])).toBe('lying');
  expect(nextPose(['lying'])).toBe('cover');
  expect(nextPose(['cover', 'spine'])).toBe('cover');
});

it('moves the page only once the box touches its edge', () => {
  const page = { top: 100, bottom: 700 };
  expect(edgePull({ top: 101, bottom: 220 }, page)).toBe(0);
  expect(edgePull({ top: 95, bottom: 215 }, page)).toBeLessThan(0);
  expect(edgePull({ top: 40, bottom: 160 }, page)).toBeLessThan(edgePull({ top: 95, bottom: 215 }, page));
  expect(edgePull({ top: 600, bottom: 720 }, page)).toBeGreaterThan(0);
});
