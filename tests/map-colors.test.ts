import { floorCells, type Shape } from '@/domain/maps/drawing';
import { isFloorAt, layGrid, readMap, survey, type Pixels, type ReadMap } from '@/domain/maps/map-reader';
import { allSteps } from '@/domain/basics/work-in-steps';

type Rgb = [number, number, number];
const [width, height] = [600, 420];
const [sea, rock, stone, upper, both, blue, white]: Rgb[] = [
  [0, 0, 72],
  [0, 0, 0],
  [120, 104, 120],
  [63, 47, 64],
  [88, 64, 88],
  [9, 158, 223],
  [250, 250, 252],
];

/** A made-up coast: a tower in the sea with a thin slanted path, and rooms on two floors inland. */
function coast(blur = 0): Pixels {
  const data = new Uint8Array(width * height * 4);
  const dot = (x: number, y: number, color: Rgb) => {
    if (x >= 0 && y >= 0 && x < width && y < height) data.set([...color, 255], (y * width + x) * 4);
  };
  const box = (left: number, top: number, wide: number, tall: number, color: Rgb) => {
    for (let y = top; y < top + tall; y++) for (let x = left; x < left + wide; x++) dot(x, y, color);
  };
  box(0, 0, width, height, rock);
  box(0, 0, 330, height, sea);
  box(41, 63, 71, 59, stone);
  // The path from the tower to the coast, 9 pixels wide.
  for (let i = 0; i < 190; i++) box(100 + i, 112 + Math.floor(i * 0.9), 9, 9, stone);
  box(280, 40, 47, 330, stone);
  box(327, 60, 80, 17, stone);
  box(405, 33, 93, 91, stone);
  box(440, 124, 17, 130, stone);
  box(385, 250, 151, 97, stone);
  // The upper floor, and where it lies over the lower one.
  box(470, 90, 101, 200, upper);
  box(470, 90, 28, 34, both);
  box(470, 250, 66, 40, both);
  // Doors in two hallways, a dot for a person, and a title of loose letters.
  box(364, 60, 4, 17, blue);
  box(440, 187, 17, 4, blue);
  box(300, 200, 7, 7, [214, 32, 49]);
  for (let i = 0; i < 16; i++) {
    box(12 + i * 11, 14, 3, 14, white);
    box(12 + i * 11, 14 + (i % 3) * 5, 8, 3, white);
  }
  if (blur === 0) return { width, height, data };
  const soft = data.slice();
  for (let y = blur; y < height - blur; y++) {
    for (let x = blur; x < width - blur; x++) {
      for (let part = 0; part < 3; part++) {
        let sum = 0;
        for (let dy = -blur; dy <= blur; dy++) {
          for (let dx = -blur; dx <= blur; dx++) sum += data[((y + dy) * width + x + dx) * 4 + part];
        }
        soft[(y * width + x) * 4 + part] = sum / (2 * blur + 1) ** 2;
      }
    }
  }
  return { width, height, data: soft };
}

const lay = (pixels: Pixels) => allSteps(layGrid(allSteps(survey(pixels))));
const at = (x: number, y: number) => ({ x: x / width, y: y / height });
const doorsIn = (shapes: Shape[]) => shapes.filter((shape) => shape.kind === 'stamp');
const away = (hex: string, color: Rgb) =>
  Math.hypot(...color.map((value, i) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) - value));

/** How many separate parts the floor has. */
function partsOf({ drawing }: ReadMap): number {
  const left = new Set(drawing.shapes.flatMap((shape) => floorCells(shape).map(String)));
  let parts = 0;
  for (const first of left) {
    parts++;
    const queue = [first];
    left.delete(first);
    for (const cell of queue) {
      const [x, y] = cell.split(',').map(Number);
      for (const next of [`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`]) {
        if (left.delete(next)) queue.push(next);
      }
    }
  }
  return parts;
}

describe.each([
  ['sharp', 0],
  ['blurry', 1],
])('a %s map of a coast', (_, blur) => {
  const laid = lay(coast(blur));
  const map = readMap(laid);
  const indexOf = (color: Rgb) =>
    [...map.colors].sort((a, b) => away(a.hex, color) - away(b.hex, color))[0].index;

  it('leaves out the sea and the rock, and the title on it', () => {
    for (const [x, y] of [
      [200, 350],
      [30, 250],
      [350, 300],
      [580, 400],
      [60, 20],
      [130, 20],
    ]) {
      expect([x, y, isFloorAt(map, at(x, y))]).toEqual([x, y, false]);
    }
    for (const [x, y] of [
      [76, 90],
      [303, 300],
      [450, 60],
      [520, 200],
      [400, 320],
      [303, 203],
    ]) {
      expect([x, y, isFloorAt(map, at(x, y))]).toEqual([x, y, true]);
    }
  });

  it('keeps a thin slanted path in one piece', () => expect(partsOf(map)).toBe(1));

  it('finds only a few colors', () => {
    expect(map.colors.length).toBeLessThanOrEqual(9);
    const tags = Object.fromEntries(
      [sea, rock, stone, upper].map((color) => [color, map.colors[indexOf(color)].tag]),
    );
    expect(tags).toEqual({ [`${sea}`]: 'out', [`${rock}`]: 'out', [`${stone}`]: [1], [`${upper}`]: [1] });
  });

  it('puts a color on another floor, and one shade on two', () => {
    const tags = { [indexOf(upper)]: [2], [indexOf(both)]: [1, 2] };
    const { shapes } = readMap(laid, { tags }).drawing;
    const { drawing, onPicture } = map;
    const levels = ([x, y]: [number, number]) => {
      const cell = [
        Math.floor((x - onPicture[4]) / onPicture[0]),
        Math.floor((y - onPicture[5]) / onPicture[3]),
      ];
      const here = shapes.filter((shape) => floorCells(shape).some((one) => `${one}` === `${cell}`));
      return [...new Set(here.map((shape) => shape.floor ?? 1))].sort();
    };
    expect(drawing.shapes.every((shape) => shape.floor === undefined)).toBe(true);
    expect(levels([420, 320])).toEqual([1]);
    expect(levels([550, 180])).toEqual([2]);
    expect(levels([505, 270])).toEqual([1, 2]);
  });

  it('turns the marks of one color into doors', () => {
    expect(doorsIn(map.drawing.shapes)).toEqual([]);
    const { drawing, onPicture } = readMap(laid, { tags: { [indexOf(blue)]: 'door' } });
    const spots = doorsIn(drawing.shapes)
      .map((door) => [door.x * onPicture[0] + onPicture[4], door.y * onPicture[3] + onPicture[5]])
      .sort(([a], [b]) => a - b);
    expect(spots).toHaveLength(2);
    [
      [366, 68],
      [448, 189],
    ].forEach(([x, y], i) => {
      expect(Math.abs(spots[i][0] - x)).toBeLessThan(9);
      expect(Math.abs(spots[i][1] - y)).toBeLessThan(9);
    });
  });
});

it('sets what a tap says, whatever was there before', () => {
  const laid = lay(coast());
  const tap = { ...at(200, 350), isFloor: false };
  const map = readMap(laid, { taps: [tap] });
  expect(isFloorAt(map, tap)).toBe(false);
  expect(isFloorAt(map, at(76, 90))).toBe(true);
});
