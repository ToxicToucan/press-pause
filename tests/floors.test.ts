import { growDrawing, growFog } from '@/domain/maps/canvas';
import { emptyDrawing, floorCells, gridOf, roomBetween, type Drawing } from '@/domain/maps/drawing';
import {
  changedFloors,
  floorAt,
  floorsOf,
  inReach,
  mapOn,
  nameFloor,
  nextTo,
  onFloor,
  putFloor,
  withFloor,
} from '@/domain/maps/floors';
import { covered, isExplored, readFog, rubFog, writeFog } from '@/domain/maps/fog';
import { readSpot, sheet, sheetSize, writeSpot, type GameMap } from '@/domain/maps/map';
import { doorAt, withLabel } from '@/domain/maps/map-words';
import { linkFloors, setDoor, stairsOn, stampAt, withStamp, type Stamp } from '@/domain/maps/stamps';
import { tidyAll } from '@/domain/maps/tidy';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const middle = { x: 0.5, y: 0.5 };
const upstairs = { ...middle, floor: 2 };
const low = roomBetween([2, 2], [6, 6]);
const high = withFloor(roomBetween([4, 4], [9, 9]), 2);
const house: Drawing = { ...emptyDrawing(sheetSize), shapes: [low, high] };
const map = (part: Partial<GameMap>) =>
  ({
    id: 'house',
    drawing: house,
    fog: null,
    here: null,
    pins: [],
    offLayers: [],
    ...part,
  }) as unknown as GameMap;

it('names floors as an elevator does, and only writes a number that is needed', () => {
  expect([2, 1, 0, -1].map(nameFloor)).toEqual(['2', '1', 'B1', 'B2']);
  expect(floorsOf(house)).toEqual([1, 2]);
  expect(floorsOf(null)).toEqual([1]);
  expect(withFloor(high, 1)).not.toHaveProperty('floor');
  expect(nextTo([0, 1, 2], 2)).toBe(1);
  expect(nextTo([0, 1, 2], 0)).toBe(1);
  expect(nextTo([1], 1)).toBeNull();
  for (const spot of [middle, upstairs]) expect(readSpot(writeSpot(spot))).toEqual(spot);
  expect(writeSpot(middle)).toBe('0.5,0.5');
});

it('changes one floor and leaves the others alone', () => {
  const empty = putFloor(house, 2, { ...house, shapes: [] });
  expect(empty.shapes).toEqual([low]);
  expect(changedFloors(house, empty)).toEqual([2]);
  expect(putFloor(house, 2, onFloor(house, 2)).shapes).toEqual([low, high]);
  expect(growDrawing(house, { left: 8, top: 0, right: 0, bottom: 0 }).shapes[1].floor).toBe(2);
  const loop = { kind: 'pen' as const, points: [0.1, 0.1, 0.4, 0.1, 0.4, 0.4, 0.1, 0.4, 0.1, 0.1], floor: 2 };
  const tidied = tidyAll({ ...house, shapes: [low, loop] });
  expect(tidied.shapes.map(({ kind, floor }) => [kind === 'pen', floor])).toEqual([
    [false, undefined],
    [false, 2],
  ]);
});

it('tells doors and words on the same square of two floors apart', () => {
  const door = stampAt('door', house, middle);
  const both = withStamp(withStamp(house, door), withFloor<Stamp>(door, 2));
  expect(both.shapes).toHaveLength(4);
  const locked = setDoor(both, doorAt(both, upstairs)!, 'locked');
  expect(doorAt(locked, upstairs)?.state).toBe('locked');
  expect(doorAt(locked, middle)?.state).not.toBe('locked');
  const words = withLabel(withLabel(house, middle, 'Hall'), upstairs, 'Attic');
  expect(onFloor(words, 2).shapes.at(-1)).toMatchObject({ kind: 'label', text: 'Attic' });
  expect(words.shapes).toHaveLength(4);
});

it('links stairs up and back on the same spot', () => {
  const stairs = stampAt('stairs', house, middle);
  const linked = linkFloors(map({ drawing: withStamp(house, stairs) }), stairs, 2)!;
  const [up, down] = stairsOn(map({ drawing: linked }), []);
  expect([up.toFloor, down.toFloor]).toEqual([2, 1]);
  expect(down.spot).toMatchObject({ x: up.spot.x, y: up.spot.y, floor: 2 });
  // Again changes nothing, and gives no second way back.
  expect(linkFloors(map({ drawing: linked }), up.stamp, 2)).toEqual(linked);
});

it('has fog of its own on each floor, and never tells what is under it', () => {
  const grid = gridOf(sheetSize);
  const one = rubFog(covered(grid), middle, 'open');
  expect(isExplored(one, upstairs)).toBe(false);
  const both = rubFog(one, { x: 0.1, y: 0.1, floor: 2 }, 'open');
  expect(readFog(writeFog(both))).toEqual(both);
  expect(readFog(writeFog(one))).toEqual(one);
  const grown = growFog(both, grid, { left: 8, top: 0, right: 0, bottom: 0 });
  expect(isExplored(grown, { x: (0.1 * 24 + 8) / 32, y: 0.1, floor: 2 })).toBe(true);
  expect(isExplored(grown, { x: (0.1 * 24 + 8) / 32, y: 0.1 })).toBe(false);

  // Floor 1 is open where only floor 2 has a door, so all floors together must not show that door.
  const secret = withStamp(house, withFloor(stampAt('door', house, middle), 2));
  const hidden = map({ drawing: secret, fog: both });
  const all = mapOn(hidden, null);
  expect(all.drawing!.shapes.some(({ kind }) => kind === 'stamp')).toBe(false);
  expect(isExplored(all.fog, middle) && isExplored(all.fog, { x: 0.1, y: 0.1 })).toBe(true);
  expect(inReach(hidden, middle, null)!.shapes.some(({ kind }) => kind === 'stamp')).toBe(false);
  expect(mapOn(hidden, 2).drawing!.shapes).toHaveLength(2);
  expect(isExplored(mapOn(hidden, 2).fog, middle)).toBe(false);
  // The same while nothing of floor 2 is explored yet.
  const fresh = mapOn(map({ drawing: secret, fog: one }), null);
  expect(fresh.drawing!.shapes.filter(({ floor }) => floor === 2).flatMap(floorCells)).toEqual([]);
  expect(fresh.drawing!.shapes.some(({ kind }) => kind === 'stamp')).toBe(false);
});

it('finds the top floor with a room at a spot', () => {
  const at = (x: number, y: number) => ({ x: x / house.across, y: y / house.down });
  expect([floorAt(house, at(5.5, 5.5)), floorAt(house, at(2.5, 2.5)), floorAt(house, at(20, 20))]).toEqual([
    2, 1, 1,
  ]);
});

it('keeps the floor of pins and the marker, how the map is turned, and all of it in a backup', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const place = await journal.places.add(gameId, { name: 'Attic', parentId: null, notes: null });
  const id = await journal.maps.add(gameId, 'House', sheet);
  await journal.maps.draw(id, house);
  const pin = await journal.maps.addPin(id, upstairs, { kind: 'place', id: place });
  await journal.maps.setHere(id, upstairs);
  await journal.maps.setTurn(id, 90);
  const read = async () => (await journal.maps.list(gameId))[0];
  expect(await read()).toMatchObject({ here: upstairs, turn: 90, pins: [upstairs] });
  await journal.maps.grow(
    id,
    { left: 8, top: 0, right: 0, bottom: 0 },
    growDrawing(house, { left: 8, top: 0, right: 0, bottom: 0 }),
  );
  expect(await read()).toMatchObject({ here: { floor: 2 }, pins: [{ floor: 2 }] });
  await journal.maps.movePin(pin, middle);
  expect((await read()).pins[0].floor).toBeUndefined();

  const file = await journal.backup.create();
  await journal.maps.setTurn(id, 0);
  await journal.backup.restore(file);
  expect(await read()).toMatchObject({
    turn: 90,
    here: { floor: 2 },
    drawing: { shapes: [{}, { floor: 2 }] },
  });
  await journal.close();
});
