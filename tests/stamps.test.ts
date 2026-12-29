import { search as find } from '@/domain/journal/search';
import { emptyDrawing, roomBetween, rubOut, shapeAt } from '@/domain/maps/drawing';
import { sheet, sheetSize } from '@/domain/maps/map';
import { fullFog } from '@/domain/maps/fog';
import { shutDoors, withLabel, withNeeds } from '@/domain/maps/map-words';
import { linkStairs, setDoor, stairsOn, stampAt, stateOf, withStamp, type Stamp } from '@/domain/maps/stamps';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const empty = emptyDrawing(sheetSize);

it('puts a stamp on a square or on the wall between two, one to a spot', () => {
  const door = stampAt('door', empty, { x: 8.1 / 24, y: 5.4 / 32 });
  expect([door.x, door.y]).toEqual([8, 5.5]);
  expect(stampAt('door', empty, { x: 1, y: 0 })).toMatchObject({ x: 23.5, y: 0.5 });
  const drawing = withStamp({ ...empty, shapes: [roomBetween([6, 4], [9, 8])] }, door);
  const locked = stampAt('key', empty, { x: 8.2 / 24, y: 5.6 / 32 });
  expect(withStamp(drawing, locked).shapes.map((shape) => 'icon' in shape && shape.icon)).toEqual([
    false,
    'key',
  ]);
  const at = { x: 8 / 24, y: 5.5 / 32 };
  expect(shapeAt(drawing, at)).toBe(door);
  // A layer that doesn't show is left alone.
  expect(shapeAt(drawing, at, ['floors'])?.kind).toBe('room');
  expect(rubOut(drawing, at)).toMatchObject({ layer: 'stamps', drawing: { shapes: [{ kind: 'room' }] } });
});

it('changes a door with each tap, and one tap opens a locked one', () => {
  const door = stampAt('door', empty, { x: 0.5, y: 0.5 });
  let drawing = withStamp(empty, door);
  const states = [0, 1, 2, 3].map(() => {
    drawing = withStamp(drawing, door);
    expect(drawing.shapes).toHaveLength(1);
    return stateOf(drawing.shapes[0] as Stamp);
  });
  expect(states).toEqual(['blocked', 'locked', 'open', 'closed']);
  expect(setDoor(drawing, door, 'locked').shapes).toEqual([{ ...door, state: 'locked' }]);
});

it('leads stairs to another floor and back, and keeps one marker for the player', async () => {
  const { maps, games, playthroughs, close } = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await games.add({ title: 'Lantern Hollow' });
  const [ground, cellar] = [await maps.add(gameId, 'Ground', sheet), await maps.add(gameId, 'Cellar', sheet)];
  const one = async (id: string) => (await maps.list(gameId)).find((map) => map.id === id)!;
  const stairs = (x: number) => stampAt('stairs', empty, { x, y: 0.5 });
  await maps.draw(ground, withStamp(empty, stairs(0.25)));
  await maps.draw(cellar, withStamp(empty, stairs(0.75)));
  const [first] = stairsOn(await one(ground), await maps.list(gameId));
  expect(first.to).toBeNull();
  await maps.drawEach(linkStairs(await one(ground), first.stamp, await one(cellar)));
  const lead = async (id: string) =>
    stairsOn(await one(id), await maps.list(gameId)).map(({ to }) => to?.name ?? null);
  expect(await lead(ground)).toEqual(['Cellar']);
  expect(await lead(cellar)).toEqual(['Ground']);

  // A new floor starts with the way back, on the same spot.
  const attic = await maps.add(gameId, 'Attic', sheet);
  await maps.draw(ground, withStamp((await one(ground)).drawing!, stairs(0.9)));
  const second = stairsOn(await one(ground), await maps.list(gameId))[1];
  await maps.drawEach(linkStairs(await one(ground), second.stamp, await one(attic), true));
  expect(await lead(attic)).toEqual(['Ground']);
  await maps.remove(cellar);
  expect(await lead(ground)).toEqual([null, 'Attic']);
  await maps.restore(cellar);

  expect(await maps.setHere(ground, { x: 0.25, y: 0.5 })).toBeNull();
  expect(await maps.setHere(cellar, { x: 0.1, y: 0.2 })).toEqual({ id: ground, at: { x: 0.25, y: 0.5 } });
  expect((await maps.list(gameId)).map(({ here }) => here)).toEqual([null, { x: 0.1, y: 0.2 }, null]);
  await maps.setOffLayers(cellar, ['lines', 'pins']);
  expect((await one(cellar)).offLayers).toEqual(['lines', 'pins']);
  expect(await playthroughs.list(gameId)).toHaveLength(1);
  await close();
});

it('writes on a map, and lists the doors to come back to', async () => {
  const { maps, games, search, close } = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await games.add({ title: 'Lantern Hollow' });
  const id = await maps.add(gameId, 'Mill', sheet);
  const at = { x: 0.5, y: 0.5 };
  const locked = { ...stampAt('door', empty, at), state: 'locked' as const };
  let drawing = withNeeds(withStamp(empty, locked), at, ' Dragon key ');
  drawing = withLabel(drawing, { x: 0.2, y: 0.2 }, 'Boss heer');
  drawing = withLabel(drawing, { x: 0.21, y: 0.2 }, 'Boss here');
  expect(drawing.shapes).toMatchObject([{ needs: 'Dragon key' }, { kind: 'label', text: 'Boss here' }]);
  expect(withLabel(drawing, { x: 0.2, y: 0.2 }, '').shapes).toHaveLength(1);
  await maps.draw(id, drawing);
  expect(shutDoors(await maps.list(gameId))).toMatchObject([{ door: { needs: 'Dragon key' }, spot: at }]);
  for (const words of ['dragon key', 'boss here']) {
    expect(find(await search.records(), words).map((hit) => hit.id)).toEqual([id]);
  }
  await maps.draw(id, setDoor(drawing, drawing.shapes[0] as Stamp, 'open'));
  expect(shutDoors(await maps.list(gameId))).toEqual([]);
  // A door under the fog isn't found yet.
  await maps.draw(id, drawing);
  await maps.cover(id, fullFog(sheetSize));
  expect(shutDoors(await maps.list(gameId))).toEqual([]);
  await close();
});
