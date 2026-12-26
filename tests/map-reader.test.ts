import { floorPlan, type Cell } from '@/domain/drawing';
import { readMap, type Pixels } from '@/domain/map-reader';

type Rgb = [number, number, number];
const side = 24;

/** A made-up map: `#` is floor, `+` is floor behind a wall with an opening to its left. */
const plan = [
  '..................',
  '.#####....####....',
  '.#####....####....',
  '.##############...',
  '.#####....####....',
  '...#......####....',
  '...#..............',
  '...######.........',
  '...######+++......',
  '...######+++......',
  '..................',
  '..................',
];

const isFloor = (x: number, y: number) => '#+'.includes(plan[y]?.[x] ?? '.');

type Look = { ground: Rgb; floor: Rgb; line: Rgb | null; grid?: Rgb; lean?: number };

function paint({ ground, floor, line, grid, lean = 0 }: Look): Pixels {
  const [width, height] = [plan[0].length * side + 13, plan.length * side + 9];
  const data = new Uint8Array(width * height * 4);
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const [fx, fy] = [(px - 7 - lean * py) / side, (py - 5 + lean * px) / side];
      const [x, y] = [Math.floor(fx), Math.floor(fy)];
      let color = isFloor(x, y) ? floor : ground;
      const offLine = Math.min(Math.abs(fx - Math.round(fx)), Math.abs(fy - Math.round(fy)));
      if (grid && offLine < 0.025) color = grid;
      if (line) {
        const near = 2 / side;
        const [cx, cy] = [Math.round(fx), Math.round(fy)];
        const isUpright = Math.abs(fx - cx) < near && isFloor(cx - 1, y) !== isFloor(cx, y);
        const isLevel = Math.abs(fy - cy) < near && isFloor(x, cy - 1) !== isFloor(x, cy);
        const isDoorway = y === 8 && Math.abs(fy - 8.5) < 0.2;
        const isBetween = plan[y]?.[cx] === '+' && plan[y]?.[cx - 1] === '#';
        const isInner = Math.abs(fx - cx) < near && isBetween && !isDoorway;
        if (isUpright || isLevel || isInner) color = line;
      }
      data.set([...color, 255], (py * width + px) * 4);
    }
  }
  return { width, height, data };
}

const white: Rgb = [250, 250, 245];
const black: Rgb = [10, 10, 14];

const filled = (cells: string) => [...cells.matchAll(/M(\d+) (\d+)h1v1/g)].map(([, x, y]): Cell => [+x, +y]);

/** The squares that came out, moved so that the first of them lies where it does in the plan. */
function shown(map: ReturnType<typeof readMap>) {
  const cells = filled(floorPlan(map!.drawing.shapes).floor);
  const left = Math.min(...cells.map(([x]) => x)) - 1;
  const top = Math.min(...cells.map(([, y]) => y)) - 1;
  return plan.map((row, y) =>
    [...row]
      .map((_, x) => (cells.some((at) => at[0] === x + left && at[1] === y + top) ? '#' : '.'))
      .join(''),
  );
}

const wanted = plan.map((row) => row.replaceAll('+', '#'));

test.each<[string, Look]>([
  ['light rooms on black', { ground: black, floor: [150, 160, 190], line: white }],
  ['rooms without lines', { ground: black, floor: [200, 180, 140], line: null }],
  ['lines on paper', { ground: white, floor: white, line: black }],
  ['lines on graph paper', { ground: white, floor: white, line: black, grid: [170, 200, 230] }],
  [
    'a photo of graph paper that leans',
    { ground: white, floor: white, line: black, grid: [170, 200, 230], lean: 0.04 },
  ],
])('reads %s', (_, look) => {
  const map = readMap(paint(look));
  expect(map!.isMeasured).toBe(true);
  expect(map!.lattice.wide).toBeCloseTo(side, 0);
  expect(shown(map)).toEqual(wanted);
});

test('a wall with an opening keeps the wall and gets a door', () => {
  const { drawing } = readMap(paint({ ground: black, floor: [150, 160, 190], line: white }))!;
  const doors = drawing.shapes.filter((shape) => shape.kind === 'stamp');
  expect(doors).toHaveLength(1);
  expect(doors[0]).toMatchObject({ icon: 'door' });
});

test('a tap turns an area into floor and back', () => {
  const pixels = paint({ ground: black, floor: [150, 160, 190], line: white });
  const [x, y] = [(11.5 * side) / pixels.width, (2.5 * side) / pixels.height];
  const without = shown(readMap(pixels, { swaps: [{ x, y }] }));
  expect(without.join('')).not.toEqual(wanted.join(''));
  // Two taps in the same area are one.
  expect(shown(readMap(pixels, { swaps: [{ x, y }, { x: x + 0.02, y }] }))).toEqual(without);
});

test('the player can say how many squares there are', () => {
  const pixels = paint({ ground: black, floor: [150, 160, 190], line: white });
  const map = readMap(pixels, { across: 36 })!;
  expect(map.drawing.across).toBeGreaterThanOrEqual(35);
  expect(map.drawing.across).toBeLessThanOrEqual(39);
});

test('an empty picture gives nothing', () => {
  const data = new Uint8Array(200 * 200 * 4).fill(255);
  expect(readMap({ width: 200, height: 200, data })).toBeNull();
});
