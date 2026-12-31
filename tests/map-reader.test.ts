import { floorPlan, type Cell } from '@/domain/maps/drawing';
import { layGrid, readMap, survey, type Pixels, type ReadMap } from '@/domain/maps/map-reader';
import { allSteps } from '@/domain/basics/work-in-steps';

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

/** Rooms that fill the picture and all hang together, around rock that nothing reaches. */
const fullPlan = [
  '........................',
  '.#######......########..',
  '.#######......########..',
  '.#####################..',
  '.#######......########..',
  '.#######......########..',
  '....#............#......',
  '....#............#......',
  '....#......#######......',
  '....#......#............',
  '.########..#..#######...',
  '.########..#..#######...',
  '.######################.',
  '.########.....#######...',
  '.########.....#######...',
  '........................',
];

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

const plain: Look = { ground: [10, 10, 14], floor: [150, 160, 190], line: [250, 250, 245] };
const white: Rgb = [250, 250, 245];
const black: Rgb = [10, 10, 14];

const filled = (cells: string) => [...cells.matchAll(/M(\d+) (\d+)h1v1/g)].map(([, x, y]): Cell => [+x, +y]);

/** The squares that came out, moved so that the first of them lies where it does in the plan. */
function shown(map: ReadMap) {
  const cells = filled(floorPlan(map.drawing.shapes).floor);
  const left = Math.min(...cells.map(([x]) => x)) - 1;
  const top = Math.min(...cells.map(([, y]) => y)) - 1;
  return plan.map((row, y) =>
    [...row]
      .map((_, x) => (cells.some((at) => at[0] === x + left && at[1] === y + top) ? '#' : '.'))
      .join(''),
  );
}

const wanted = plan.map((row) => row.replaceAll('+', '#'));

const read = (pixels: Pixels) => readMap(allSteps(layGrid(allSteps(survey(pixels)))));

test.each<[string, Look]>([
  ['light rooms on black', plain],
  ['rooms without lines', { ground: black, floor: [200, 180, 140], line: null }],
  ['lines on paper', { ground: white, floor: white, line: black }],
  ['lines on graph paper', { ground: white, floor: white, line: black, grid: [170, 200, 230] }],
  [
    'a photo of graph paper that leans',
    { ground: white, floor: white, line: black, grid: [170, 200, 230], lean: 0.04 },
  ],
])('reads %s', (_, look) => {
  const map = read(paint(look));
  expect(map.onPicture[0]).toBeCloseTo(side, 0);
  expect(shown(map)).toEqual(wanted);
});

test('rooms that fill the picture are not taken for a sheet of paper', () => {
  const [width, height] = [fullPlan[0].length * side, fullPlan.length * side];
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const isRoom = fullPlan[Math.floor(i / width / side)][Math.floor((i % width) / side)] === '#';
    data.set([...(isRoom ? [140, 150, 170] : black), 255], i * 4);
  }
  const { drawing } = read({ width, height, data });
  const cells = filled(floorPlan(drawing.shapes).floor);
  const isIn = (x: number, y: number) => cells.some((at) => at[0] === x && at[1] === y);
  expect(fullPlan.map((row, y) => [...row].map((_, x) => (isIn(x, y) ? '#' : '.')).join(''))).toEqual(
    fullPlan,
  );
});

test('a wall with an opening keeps the wall and gets a door', () => {
  const { drawing } = read(paint(plain));
  const doors = drawing.shapes.filter((shape) => shape.kind === 'stamp');
  expect(doors).toHaveLength(1);
  expect(doors[0]).toMatchObject({ icon: 'door' });
});

test('a tap turns an area into nothing, and another one brings it back', () => {
  const pixels = paint(plain);
  const laid = allSteps(layGrid(allSteps(survey(pixels))));
  const tap = { x: (11.5 * side) / pixels.width, y: (2.5 * side) / pixels.height };
  expect(shown(readMap(laid, { taps: [tap] }))).not.toEqual(wanted);
  expect(shown(readMap(laid, { taps: [tap, { ...tap, x: tap.x + 0.02 }] }))).toEqual(wanted);
});

test('only what is tapped can become floor', () => {
  const pixels = paint(plain);
  const laid = allSteps(layGrid(allSteps(survey(pixels))));
  expect(readMap(laid, { isOnlyTapped: true }).drawing.shapes).toEqual([]);
  const inLastRoom = { x: (10.5 * side) / pixels.width, y: (9.5 * side) / pixels.height };
  const { drawing } = readMap(laid, { isOnlyTapped: true, taps: [inLastRoom] });
  expect(drawing.shapes).toMatchObject([{ kind: 'room', width: 3, height: 2 }]);
});

test('squares can be made smaller', () => {
  const found = allSteps(survey(paint(plain)));
  const { across } = readMap(allSteps(layGrid(found))).drawing;
  const smaller = readMap(allSteps(layGrid(found, found.wide / 2))).drawing.across;
  expect(Math.abs(smaller - 2 * across)).toBeLessThanOrEqual(2);
});

test('an empty picture has no rooms', () => {
  const data = new Uint8Array(200 * 200 * 4).fill(255);
  expect(read({ width: 200, height: 200, data }).drawing.shapes).toEqual([]);
});
