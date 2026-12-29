import { packagingOf, sizeOfBox } from '@/components/bookcase/packaging';
import { hasLogo } from '@/components/bookcase/console-logo';
import { boxSize, planDrop, roomOf, seatsOf, toSlots } from '@/domain/shelves/bookcase';
import { boxKindOf, boxKinds, boxSizeOf, highestBox, type BoxKindName } from '@/domain/shelves/box-kinds';
import { consoleJoke } from '@/domain/shelves/console-names';

const systems = [
  'Nintendo Entertainment System',
  'Family Computer',
  'Super Nintendo Entertainment System',
  'Super Famicom',
  'Nintendo 64',
  'Nintendo GameCube',
  'Wii',
  'Wii U',
  'Nintendo Switch',
  'Nintendo Switch 2',
  'Game Boy',
  'Game Boy Color',
  'Game Boy Advance',
  'Nintendo DS',
  'Nintendo DSi',
  'Nintendo 3DS',
  'New Nintendo 3DS',
  'Virtual Boy',
  'PlayStation',
  'PlayStation 2',
  'PlayStation 3',
  'PlayStation 4',
  'PlayStation 5',
  'PlayStation Portable',
  'PlayStation Vita',
  'Xbox',
  'Xbox 360',
  'Xbox One',
  'Xbox Series X|S',
  'Xbox Series S',
  'Sega Master System/Mark III',
  'Sega Mega Drive/Genesis',
  'Sega Mega Drive',
  'Sega CD',
  'Sega Saturn',
  'Dreamcast',
  'Sega Game Gear',
  'PC (Microsoft Windows)',
];
const game = (platform: string | null, title = 'Lantern', releaseYear: number | null = 2001) => ({
  platform,
  title,
  releaseYear,
});

test('every system with a joke has a box and a logo', () => {
  for (const system of systems) {
    const joke = consoleJoke(system, false);
    expect([system, joke && hasLogo(joke.logo)]).toEqual([system, true]);
    expect([system, boxKindOf(system, 2001)]).not.toEqual([system, 'everyday']);
  }
  expect(hasLogo(consoleJoke('PC', true)!.logo)).toBe(true);
  expect(hasLogo(consoleJoke(null, false)!.logo)).toBe(true);
});

test('no console is PP in the everyday case, and an unknown one keeps its name', () => {
  expect(packagingOf(game(null), true)).toMatchObject({ kind: 'everyday', tag: ['PP', 'PP'] });
  expect(packagingOf(game('Zeemote'), true)).toEqual({
    kind: 'everyday',
    joke: null,
    tag: ['Zeemote', 'Zeemote'],
  });
  expect(packagingOf(game('constructor'), true)).toMatchObject({ kind: 'everyday', joke: null });
  expect(boxKindOf('PC', 1994)).toBe('big');
  expect(boxKindOf('PC', null)).toBe('disc');
});

test('with the jokes off, boxes only say real names', () => {
  for (const system of systems) expect(packagingOf(game(system), false).joke).toBeNull();
  expect(packagingOf(game('PlayStation 2'), false).tag).toEqual(['PS2', 'PS2']);
  expect(packagingOf(game(null), false).tag).toBeNull();
});

test('boxes keep to the height of a shelf, and the same question gives the same size', () => {
  const size = boxSize(90);
  expect(boxSizeOf('everyday', 90)).toEqual(size);
  for (const kind of Object.keys(boxKinds) as BoxKindName[])
    for (const width of [84, 90, 112]) {
      expect(boxSizeOf(kind, width).height).toBeLessThanOrEqual(highestBox(width));
      expect(boxSizeOf(kind, width)).toBe(boxSizeOf(kind, width));
      expect(boxSizeOf(kind, width).depth).toBeGreaterThanOrEqual(20);
    }
  const long = 'The Long Way Home from the Lighthouse';
  expect(sizeOfBox(game('PlayStation 4', long), 90, true).depth).toBeGreaterThan(
    sizeOfBox(game('PlayStation 4'), 90, true).depth,
  );
});

test('boxes of different sizes stand and lie without overlapping', () => {
  const size = boxSize(90);
  const [big, small, wide] = (['big', 'small', 'wide'] as const).map((kind) => boxSizeOf(kind, 90));
  const lying = (id: string, own: typeof big) => ({ id, pose: 'lying' as const, size: own });
  const { slots } = toSlots([lying('a', big), lying('b', small), lying('c', big)], size);
  expect(slots.map(({ ids }) => ids)).toEqual([['a', 'b'], ['c']]);
  expect(seatsOf(slots).get('b')).toMatchObject({ level: 1, up: big.depth });
  const covers = toSlots(
    [
      { id: 'a', pose: 'cover', size: wide },
      { id: 'b', pose: 'cover', size: small },
    ],
    size,
  ).slots;
  expect(covers[1].at).toBeGreaterThan(roomOf(wide, 'cover').wide);
  const items = [lying('a', big), lying('b', small)];
  const plan = planDrop({ items, held: [lying('c', small)], size, divided: false }, 90);
  expect(plan.seats[0].up).toBe(big.depth + (plan.seats[0].level === 2 ? small.depth : 0));
});
