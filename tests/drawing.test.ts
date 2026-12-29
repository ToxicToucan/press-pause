import {
  emptyDrawing,
  floorPlan,
  gridOf,
  lineTo,
  penLine,
  readDrawing,
  roomBetween,
  shapeAt,
  type Drawing,
  type Shape,
} from '@/domain/maps/drawing';
import { fogShape, fullFog, isExplored, readFog, rubAlong, rubFog, writeFog } from '@/domain/maps/fog';
import { sheetSize } from '@/domain/maps/map';

const grid = gridOf(sheetSize);
/** The middle of a square. */
const middle = (x: number, y: number) => ({ x: (x + 0.5) / grid.across, y: (y + 0.5) / grid.down });
const drawingOf = (...shapes: Shape[]): Drawing => ({ ...grid, shapes });

describe('drawing on a map', () => {
  it('has square cells on a sheet and on a wide picture', () => {
    expect(grid).toEqual({ across: 24, down: 32 });
    expect(gridOf({ width: 1600, height: 900 })).toEqual({ across: 32, down: 18 });
  });

  it('makes the same room whichever corner the finger starts from', () => {
    const room = { kind: 'room', x: 2, y: 3, width: 4, height: 5 };
    expect(roomBetween([2, 3], [5, 7])).toEqual(room);
    expect(roomBetween([5, 3], [2, 7])).toEqual(room);
  });

  it('opens a doorway where a path meets a room, and a wall everywhere else', () => {
    const room = roomBetween([0, 0], [1, 1]);
    const alone = floorPlan([room]).walls;
    // Two squares on each of four sides, and none inside.
    expect(alone.match(/M/g)).toHaveLength(8);
    const into: Shape = {
      kind: 'path',
      cells: [
        [3, 0],
        [2, 0],
      ],
    };
    const { walls } = floorPlan([room, into]);
    expect(walls).not.toContain('M2 0v1');
    // Beside the room without leading in, there is a wall between them.
    const beside: Shape = {
      kind: 'path',
      cells: [
        [2, 0],
        [2, 1],
        [2, 2],
      ],
    };
    expect(floorPlan([room, beside]).walls).toContain('M2 0v1');
    // Rooms that overlap are one.
    expect(floorPlan([room, roomBetween([1, 0], [2, 1])]).walls.match(/M/g)).toHaveLength(10);
  });

  it('finds a line before the room under it, and the newest first', () => {
    const line: Shape = { kind: 'pen', points: [0.1, 0.1, 0.3, 0.1] };
    const [old, next] = [roomBetween([0, 0], [9, 9]), roomBetween([3, 3], [6, 6])];
    const drawing = drawingOf(line, old, next);
    expect(shapeAt(drawing, { x: 0.2, y: 0.11 })).toBe(line);
    expect(shapeAt(drawing, middle(4, 5))).toBe(next);
    expect(shapeAt(drawing, middle(8, 8))).toBe(old);
    expect(shapeAt(drawing, middle(20, 20))).toBeNull();
  });

  it('leaves out points that say nothing, and draws a tap as a dot', () => {
    const dot = lineTo([], { x: 0.5, y: 0.5 });
    expect(lineTo(dot, { x: 0.5001, y: 0.5 })).toBe(dot);
    expect(penLine({ kind: 'pen', points: dot }, grid)).toBe('M12 16h0.01');
    expect(penLine({ kind: 'pen', points: [0, 0, 0.5, 0, 0.5, 0.5] }, grid)).toBe('M0 0Q12 0 12 8L12 16');
  });

  it('reads back what it saved, and nothing from something broken', () => {
    const drawing = drawingOf(roomBetween([1, 1], [4, 4]));
    expect(readDrawing(JSON.stringify(drawing))).toEqual(drawing);
    expect(readDrawing(JSON.stringify(emptyDrawing(sheetSize)))).toBeNull();
    expect(readDrawing('{')).toBeNull();
    const odd = { ...drawing, shapes: [{ kind: 'pen' }, null, ...drawing.shapes] };
    expect(readDrawing(JSON.stringify(odd))).toEqual(drawing);
  });
});

describe('fog', () => {
  const full = fullFog(sheetSize);

  it('covers everything until it is rubbed away, and can be put back', () => {
    const spot = middle(10, 10);
    expect(isExplored(null, spot)).toBe(true);
    expect(isExplored(full, spot)).toBe(false);
    const open = rubFog(full, spot, 'open');
    expect(isExplored(open, spot)).toBe(true);
    expect(isExplored(open, middle(14, 10))).toBe(false);
    expect(rubFog(open, spot, 'covered')).toEqual(full);
    expect(rubFog(open, spot, 'open')).toBe(open);
    // The very edge belongs to the last square.
    expect(isExplored(rubFog(full, { x: 1, y: 1 }, 'open'), { x: 1, y: 1 })).toBe(true);
  });

  it('leaves no gaps behind a fast finger', () => {
    const open = rubAlong(full, middle(1, 1), middle(22, 30), 'open');
    for (let i = 0; i <= 20; i++) {
      expect(isExplored(open, middle(1 + (21 * i) / 20, 1 + (29 * i) / 20))).toBe(true);
    }
  });

  it('comes back as it was, and covers everything when it can’t be read', () => {
    const fog = rubFog(full, middle(3, 3), 'open');
    expect(readFog(writeFog(fog))).toEqual(fog);
    expect(readFog(null)).toBeNull();
    for (const broken of ['x', '2x2:111', '0x0:'])
      expect(isExplored(readFog(broken), middle(1, 1))).toBe(false);
  });

  it('draws only the squares that are covered', () => {
    expect(fogShape({ across: 3, down: 1, open: '010' })).toEqual({
      dark: 'M0 0h1v1.05h-1zM2 0h1v1.05h-1z',
      light: 'M0 0h1v1h-1zM2 0h1v1h-1z',
    });
  });
});
