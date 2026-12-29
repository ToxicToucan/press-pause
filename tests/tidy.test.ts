import {
  emptyDrawing,
  floorCells,
  floorPlan,
  gridOf,
  roomBetween,
  rubOut,
  type Drawing,
  type Shape,
} from '@/domain/maps/drawing';
import { sheetSize } from '@/domain/maps/map';
import { tidy, tidyAll } from '@/domain/maps/tidy';

const grid = gridOf(sheetSize);
const empty = emptyDrawing(sheetSize);
type At = [x: number, y: number];

/** A line through these corners, in squares, as an unsteady finger draws it. */
function by(hand: At[], shake = 0.35): number[] {
  const points: number[] = [];
  hand.slice(1).forEach(([toX, toY], i) => {
    const [x, y] = hand[i];
    const steps = Math.ceil(Math.hypot(toX - x, toY - y) / 0.4);
    for (let step = 0; step < steps; step++) {
      const wave = shake * Math.sin((i * 7 + step) * 0.9);
      const part = step / steps;
      points.push(x + (toX - x) * part + wave, y + (toY - y) * part - wave);
    }
  });
  points.push(...hand[hand.length - 1]);
  return points.map((value, i) => value / (i % 2 ? grid.down : grid.across));
}
const circle = (x: number, y: number, r: number, part = 1): At[] =>
  Array.from({ length: 25 }, (_, i) => {
    const turn = (i / 24) * 2 * Math.PI * part;
    return [x + r * Math.cos(turn), y + r * Math.sin(turn)];
  });
const cellsOf = (shape: Shape | null) => floorCells(shape!).map(String).sort();
const onto = (...shapes: Shape[]): Drawing => ({ ...empty, shapes });

describe('drawings that fall into place', () => {
  it('makes a room of a shaky box, closed or not quite, or past its start', () => {
    const room = roomBetween([4, 5], [10, 11]);
    const box: At[] = [
      [4.1, 5.2],
      [10.8, 4.9],
      [11.1, 12.1],
      [3.9, 11.8],
    ];
    expect(tidy(by([...box, [4, 5.3]]), empty)).toEqual(room);
    expect(tidy(by([...box, [4.2, 7]]), empty)).toEqual(room);
    expect(tidy(by([...box, [4, 5.3], [6, 5.1]]), empty)).toEqual(room);
  });

  it('keeps a circle round, makes a room of a small one, and stays on the map', () => {
    const round = tidy(by(circle(12, 12, 4)), empty);
    expect(round?.kind).toBe('area');
    const cells = cellsOf(round);
    // Its corners are empty and its sides aren't.
    expect(cells).not.toContain('8,8');
    expect(cells).toContain('8,12');
    expect(Math.abs(cells.length - Math.PI * 16)).toBeLessThan(8);
    expect(tidy(by(circle(5, 5, 1), 0), empty)).toMatchObject({ kind: 'room', width: 2, height: 2 });
    const { x, y, width, height } = tidy(by(circle(23.5, 31.5, 1.4), 0), empty) as Shape & { kind: 'room' };
    expect([x + width, y + height]).toEqual([24, 32]);
  });

  it('keeps the corner of a room in the shape of an L', () => {
    const shape = tidy(
      by([
        [3, 3],
        [13, 3],
        [13, 8],
        [8, 8],
        [8, 14],
        [3, 14],
        [3.2, 3.3],
      ]),
      empty,
    );
    expect(shape?.kind).toBe('area');
    const cells = cellsOf(shape);
    expect(cells).toHaveLength(10 * 5 + 5 * 6);
    expect(cells).toContain('12,7');
    expect(cells).not.toContain('9,9');
    // One room has no walls inside.
    expect(floorPlan([shape!]).walls.match(/M/g)).toHaveLength(2 * (10 + 11));
  });

  it('makes straight hallways, with corners, and leads them into a room nearby', () => {
    expect(
      tidy(
        by([
          [2.5, 5.2],
          [9.6, 5.9],
        ]),
        empty,
      ),
    ).toEqual({
      kind: 'path',
      cells: [2, 3, 4, 5, 6, 7, 8, 9].map((x) => [x, 5]),
    });
    const corner = tidy(
      by([
        [2.5, 5.5],
        [9.5, 5.5],
        [9.5, 12.5],
      ]),
      empty,
    );
    expect(cellsOf(corner)).toHaveLength(8 + 7);
    const room = roomBetween([12, 3], [16, 8]);
    const into = tidy(
      by([
        [3.5, 5.5],
        [9.6, 5.5],
      ]),
      onto(room),
    );
    expect((into as Shape & { kind: 'path' }).cells.at(-1)).toEqual([11, 5]);
    expect(floorPlan([room, into!]).walls).not.toContain('M12 5v1');
    // Each square is next to the one before, or walls would come between them.
    const { cells } = tidy(
      by([
        [2, 2],
        [15, 20],
      ]),
      empty,
    ) as Shape & { kind: 'path' };
    for (let i = 1; i < cells.length; i++)
      expect(Math.abs(cells[i][0] - cells[i - 1][0]) + Math.abs(cells[i][1] - cells[i - 1][1])).toBe(1);
  });

  it('makes nothing of a tap', () => {
    expect(tidy([0.5, 0.5], empty)).toBeNull();
    expect(tidy([0.5, 0.5, 0.505, 0.5], empty)).toBeNull();
  });

  it('turns lines that were there into rooms, also a room drawn one wall at a time', () => {
    const walls: At[][] = [
      [
        [4, 4],
        [10, 4],
      ],
      [
        [10, 10],
        [10.2, 4.3],
      ],
      [
        [4, 10.3],
        [4, 4.4],
      ],
      [
        [4.2, 10],
        [10, 10.4],
      ],
      [
        [10.5, 7.5],
        [17, 7.5],
      ],
    ];
    const drawing = onto(...walls.map((wall): Shape => ({ kind: 'pen', points: by(wall, 0.1) })), {
      kind: 'pen',
      points: [0.9, 0.9],
    });
    const { shapes } = tidyAll(drawing);
    expect(shapes.map(({ kind }) => kind)).toEqual(['room', 'path', 'pen']);
    expect(shapes[0]).toEqual(roomBetween([4, 4], [9, 9]));
  });
});

describe('rubbing out', () => {
  const middle = (x: number, y: number) => ({ x: (x + 0.5) / grid.across, y: (y + 0.5) / grid.down });

  it('takes only what is under the finger, and the rest of a room stays open inside', () => {
    const room = roomBetween([2, 2], [6, 6]);
    const { drawing } = rubOut(onto(room), middle(2, 2))!;
    expect(drawing.shapes[0].kind).toBe('area');
    expect(cellsOf(drawing.shapes[0])).toHaveLength(24);
    let left = drawing;
    for (let y = 2; y <= 6; y++)
      for (let x = 2; x <= 6; x++) left = rubOut(left, middle(x, y))?.drawing ?? left;
    expect(left.shapes).toEqual([]);
    expect(rubOut(left, middle(3, 3))).toBeNull();
  });

  it('cuts a hallway and a line in two, and lines before the room under them', () => {
    const path: Shape = { kind: 'path', cells: [2, 3, 4, 5, 6].map((x) => [x, 20]) };
    expect(rubOut(onto(path), middle(4, 20))!.drawing.shapes).toEqual([
      {
        kind: 'path',
        cells: [
          [2, 20],
          [3, 20],
        ],
      },
      {
        kind: 'path',
        cells: [
          [5, 20],
          [6, 20],
        ],
      },
    ]);
    const line: Shape = { kind: 'pen', points: [0.1, 0.1, 0.5, 0.1] };
    const room = roomBetween([0, 0], [20, 9]);
    const rubbed = rubOut(onto(room, line), { x: 0.3, y: 0.1 })!;
    expect(rubbed.layer).toBe('lines');
    expect(rubbed.drawing.shapes.map(({ kind }) => kind)).toEqual(['room', 'pen', 'pen']);
    expect(rubbed.drawing.shapes[0]).toBe(room);
    // Once on lines, the room is left alone.
    expect(rubOut(rubbed.drawing, { x: 0.3, y: 0.1 }, ['lines'])).toBeNull();
    expect(rubOut(rubbed.drawing, { x: 0.3, y: 0.1 })!.layer).toBe('floors');
  });
});
