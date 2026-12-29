import {
  followGrowth,
  growCanvas,
  growDrawing,
  readCanvas,
  roomNeeded,
  sizeOn,
  writeCanvas,
} from '@/domain/maps/canvas';
import { emptyDrawing, floorCells, roomBetween } from '@/domain/maps/drawing';
import { isExplored, fullFog, rubFog } from '@/domain/maps/fog';
import { fit, placeMap, sheet, sheetSize } from '@/domain/maps/map';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const grid = { across: 24, down: 32 };

it('makes room near and past the edge, in steps, and not without end', () => {
  expect(roomNeeded([0.5, 0.5], grid, 2)).toBeNull();
  expect(roomNeeded([0.5, 0.5, 0.97, 0.5], grid, 2)).toEqual({ left: 0, top: 0, right: 8, bottom: 0 });
  expect(roomNeeded([-0.4, 0.5, 0.5, 1.1], grid, 2)).toEqual({ left: 16, top: 0, right: 0, bottom: 8 });
  expect(roomNeeded([1, 0.5], { across: 156, down: 32 }, 2)).toBeNull();
});

it('keeps what was there where it is on the screen', () => {
  const by = { left: 8, top: 0, right: 0, bottom: 0 };
  const canvas = growCanvas(null, grid, by);
  expect(readCanvas(writeCanvas(canvas))).toEqual(canvas);
  expect(readCanvas('nonsense')).toBeNull();
  const box = { width: 390, height: 560 };
  const size = sizeOn(sheetSize, canvas);
  expect(size).toEqual({ width: 1600, height: 1600 });
  const { still, next } = followGrowth({ x: 0.5, y: 0.5, zoom: 1 }, null, canvas, {
    before: fit(sheetSize, box),
    after: fit(size, box),
  });
  const [before, after] = [placeMap(sheetSize, box, { x: 0.5, y: 0.5, zoom: 1 }), placeMap(size, box, still)];
  expect(after.width / 32).toBeCloseTo(before.width / 24);
  expect(after.left + (after.width * 8) / 32).toBeCloseTo(before.left);
  // Then it slides to the new part on the left.
  expect(next.x).toBeLessThan(still.x);
});

it('moves pins, fog, the marker and the drawing along in the journal', async () => {
  const { maps, games, places, close } = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await games.add({ title: 'Lantern Hollow' });
  const id = await maps.add(gameId, 'Cave', sheet);
  const place = await places.add(gameId, { name: 'Mill', parentId: null, notes: null });
  const spot = { x: 0.25, y: 0.5 };
  await maps.addPin(id, spot, { kind: 'place', id: place });
  await maps.setHere(id, spot);
  await maps.cover(id, rubFog(fullFog(sheetSize), spot, 'open'));
  const drawing = { ...emptyDrawing(sheetSize), shapes: [roomBetween([5, 15], [7, 17])] };
  await maps.draw(id, drawing);
  for (const by of [
    { left: 8, top: 0, right: 0, bottom: 0 },
    { left: 0, top: 8, right: 8, bottom: 0 },
  ]) {
    const [now] = await maps.list(gameId);
    await maps.grow(id, by, growDrawing(now.drawing!, by));
  }
  const [map] = await maps.list(gameId);
  expect(map.canvas).toEqual({ across: 40, down: 40, left: 8, top: 8, wide: 24, tall: 32 });
  const moved = { x: (0.25 * 24 + 8) / 40, y: (0.5 * 32 + 8) / 40 };
  for (const at of [map.pins[0], map.here!]) {
    expect(at.x).toBeCloseTo(moved.x, 3);
    expect(at.y).toBeCloseTo(moved.y, 3);
  }
  expect(isExplored(map.fog, moved)).toBe(true);
  expect(isExplored(map.fog, { x: 0.05, y: 0.05 })).toBe(false);
  expect(floorCells(map.drawing!.shapes[0])[0]).toEqual([13, 23]);
  await close();
});
