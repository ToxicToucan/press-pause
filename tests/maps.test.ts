import { blankEntry } from '@/domain/journal/entry';
import {
  isSmallMap,
  mapSearch,
  mostZoomOf,
  moveView,
  parseMapName,
  pinsOn,
  placeMap,
  pointOf,
  sheet,
  sheetSize,
  spotAt,
  startView,
  turnView,
  type MapView,
} from '@/domain/maps/map';
import { roomBetween } from '@/domain/maps/drawing';
import { fullFog, isExplored, rubFog } from '@/domain/maps/fog';
import { blankPerson } from '@/domain/world/person';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const picture = { data: 'QUJD', width: 1600, height: 900 };

async function withMap() {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const mapId = await journal.maps.add(gameId, ' Town ', picture);
  const placeId = await journal.places.add(gameId, { name: 'Mill', parentId: null, notes: null });
  const door = await journal.entries.add({
    ...blankEntry,
    gameId,
    kind: 'discovery',
    text: 'Moon door',
    placeId,
  });
  const personId = await journal.people.add(gameId, { ...blankPerson, name: 'Spider Faces' });
  const list = () => journal.maps.list(gameId);
  return { journal, gameId, mapId, placeId, door, personId, list };
}

describe('looking at a map', () => {
  const map = { width: 1600, height: 900 };
  const closed = { width: 382, height: 560 };
  const opened = { width: 840, height: 560 };
  const doorway = { x: 0.31, y: 0.72 };

  it('keeps a pin on the same doorway at any size, zoom and turn of the phone', () => {
    let view: MapView = startView(map, closed);
    view = moveView(map, closed, view, { x: 40, y: -25, scale: 1.7, at: { x: 100, y: 300 } });
    for (const box of [closed, opened, { width: 560, height: 382 }]) {
      const layout = placeMap(map, box, view);
      const point = pointOf(layout, doorway);
      const back = spotAt(layout, point)!;
      expect(back.x).toBeCloseTo(doorway.x);
      expect(back.y).toBeCloseTo(doorway.y);
      // The same dot of the picture, whatever its size on the screen.
      expect((point.x - layout.left) / (layout.width / map.width)).toBeCloseTo(doorway.x * map.width);
    }
  });

  it('keeps what is between two fingers between them', () => {
    const view: MapView = { x: 0.5, y: 0.5, zoom: 4 };
    const at = { x: 120, y: 200 };
    const before = spotAt(placeMap(map, closed, view), at)!;
    const after = moveView(map, closed, view, { x: 10, y: 6, scale: 1.3, at });
    const moved = spotAt(placeMap(map, closed, after), { x: 130, y: 206 })!;
    expect(moved.x).toBeCloseTo(before.x);
    expect(moved.y).toBeCloseTo(before.y);
  });

  it.each([0, 45, 90, 180, 270])('works the same on a map turned by %i degrees', (turn) => {
    const view: MapView = { x: 0.4, y: 0.6, zoom: 4, turn };
    const layout = placeMap(map, closed, view);
    const back = spotAt(layout, pointOf(layout, doorway))!;
    expect([back.x, back.y]).toEqual([expect.closeTo(doorway.x), expect.closeTo(doorway.y)]);
    const at = { x: 180, y: 260 };
    const before = spotAt(layout, at)!;
    const after = moveView(map, closed, view, { x: 10, y: 6, scale: 1.3, at });
    const moved = spotAt(placeMap(map, closed, after), { x: 190, y: 266 })!;
    expect([moved.x, moved.y]).toEqual([expect.closeTo(before.x), expect.closeTo(before.y)]);
    // All of it fits at first, and the spot in the middle stays there while it turns.
    const whole = placeMap(map, closed, { x: 0.5, y: 0.5, zoom: 1, turn });
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const corner = pointOf(whole, { x, y });
      expect(corner.x).toBeGreaterThan(-0.01);
      expect(corner.x).toBeLessThan(closed.width + 0.01);
      expect(corner.y).toBeGreaterThan(-0.01);
      expect(corner.y).toBeLessThan(closed.height + 0.01);
    }
    const turnedMore = placeMap(map, closed, turnView(map, closed, view, turn + 90));
    expect(turnedMore.width).toBeCloseTo(layout.width);
  });

  it('has the top right of the map at the bottom right after a quarter to the right', () => {
    const layout = placeMap(map, closed, { x: 0.5, y: 0.5, zoom: 1, turn: 90 });
    const corner = pointOf(layout, { x: 1, y: 0 });
    expect(corner.x).toBeGreaterThan(closed.width / 2);
    expect(corner.y).toBeGreaterThan(closed.height / 2);
  });

  it('never leaves an empty edge beside a large map, or zooms without end', () => {
    const far = moveView(map, closed, startView(map, closed), { x: 9999, y: 9999, scale: 1 });
    expect(placeMap(map, closed, far)).toMatchObject({ left: 0, top: 0 });
    // Dragging back starts at once, instead of first making up for the way too far.
    const back = moveView(map, closed, far, { x: -30, y: 0, scale: 1 });
    expect(placeMap(map, closed, back).left).toBeCloseTo(-30);
    expect(moveView(map, closed, far, { x: 0, y: 0, scale: 999 }).zoom).toBe(mostZoomOf(map, closed));
    expect(moveView(map, closed, far, { x: 0, y: 0, scale: 0.001 }).zoom).toBe(1);
  });

  it('can bring any spot to the middle while picking one', () => {
    const all: MapView = { x: 0.5, y: 0.5, zoom: 1 };
    const corner = moveView(map, closed, all, { x: 9999, y: 9999, scale: 1 }, true);
    expect(corner).toMatchObject({ x: 0, y: 0 });
    expect(spotAt(placeMap(map, closed, all), { x: 10, y: 5 })).toBeNull();
  });
});

it('names a map that got no name', () => {
  expect(parseMapName('  Castle   2F ', [])).toBe('Castle 2F');
  expect(parseMapName('', [])).toBe('Map');
  expect(parseMapName(' ', ['Map', 'Map 2'])).toBe('Map 3');
  expect(() => parseMapName('a'.repeat(101), [])).toThrow('under 100');
});

it('pins places, discoveries and characters, and finds them both ways', async () => {
  const { journal, gameId, mapId, placeId, door, personId, list } = await withMap();
  await journal.maps.addPin(mapId, { x: 0.25, y: 0.5 }, { kind: 'place', id: placeId });
  const pin = await journal.maps.addPin(mapId, { x: 1.4, y: 0.1 }, { kind: 'entry', id: door.id });
  await journal.maps.addPin(mapId, { x: 0.3, y: 0.3 }, { kind: 'person', id: personId });
  const [map] = await list();
  expect(map.name).toBe('Town');
  expect(map.pins.map(({ x, y, target }) => [x, y, target.kind])).toEqual([
    [0.25, 0.5, 'place'],
    // Never off the map.
    [1, 0.1, 'entry'],
    [0.3, 0.3, 'person'],
  ]);
  expect(pinsOn([map], { kind: 'entry', id: door.id }).map((found) => found.pin.id)).toEqual([pin]);

  await journal.maps.movePin(pin, { x: 0.6, y: 0.7 });
  await journal.maps.removePin(pin);
  expect((await list())[0].pins).toHaveLength(2);
  expect(await journal.entries.find(door.id)).toMatchObject({ text: 'Moon door' });
  await journal.maps.restorePin(pin);
  expect((await list())[0].pins.find(({ id }) => id === pin)).toMatchObject({ x: 0.6, y: 0.7 });

  const { id: other } = await journal.games.add({ title: 'Tidewatch' });
  expect(await journal.maps.list(other)).toEqual([]);
  const elsewhere = await journal.places.add(other, { name: 'Pier', parentId: null, notes: null });
  await expect(journal.maps.addPin(mapId, { x: 0, y: 0 }, { kind: 'place', id: elsewhere })).rejects.toThrow(
    'no longer here',
  );
  await expect(journal.maps.addPin(mapId, { x: NaN, y: 0 }, { kind: 'place', id: placeId })).rejects.toThrow(
    'Pick a spot',
  );
  expect(gameId).not.toBe(other);
});

it('takes a pin away with what it stands for, and brings both back', async () => {
  const { journal, mapId, placeId, list } = await withMap();
  await journal.maps.addPin(mapId, { x: 0.25, y: 0.5 }, { kind: 'place', id: placeId });
  await journal.places.remove(placeId);
  expect((await list())[0].pins).toEqual([]);
  await journal.places.restore(placeId);
  expect((await list())[0].pins).toHaveLength(1);
  await journal.places.remove(placeId);
  await journal.trash.erase('place', placeId);
  expect((await list())[0].pins).toEqual([]);
});

it('keeps pins when the picture changes, and undoes that', async () => {
  let { journal, gameId, mapId, placeId, list } = await withMap();
  await journal.maps.addPin(mapId, { x: 0.25, y: 0.5 }, { kind: 'place', id: placeId });
  const [{ pictureId: old, pins }] = await list();
  const before = await journal.maps.edit(mapId, 'Old town', { ...picture, data: 'REVG' });
  expect((await list())[0]).toMatchObject({ name: 'Old town', pins });
  await journal.maps.edit(mapId, before.name, before.pictureId);
  expect((await list())[0]).toMatchObject({ name: 'Town', pictureId: old });
  await journal.close();
  // Starting the app clears out what nothing uses.
  journal = await open('later');
  expect(await journal.photos.room()).toMatchObject({ count: 1 });
  expect(await journal.games.findPhoto((await journal.maps.list(gameId))[0].pictureId)).toEqual(picture);
});

it('deletes a map to Deleted, and for good with its pins and picture', async () => {
  const { journal, mapId, placeId, list } = await withMap();
  await journal.maps.addPin(mapId, { x: 0.25, y: 0.5 }, { kind: 'place', id: placeId });
  await journal.maps.remove(mapId);
  expect(await list()).toEqual([]);
  expect(await journal.trash.list()).toMatchObject([{ kind: 'map', title: 'Town' }]);
  await journal.trash.restore('map', mapId);
  expect((await list())[0].pins).toHaveLength(1);
  await journal.maps.remove(mapId);
  await journal.trash.erase('map', mapId);
  expect(await journal.photos.room()).toMatchObject({ count: 0 });
  expect(await journal.places.list((await journal.games.list())[0].id)).toHaveLength(1);
});

it('has one marker, also when an older map comes back', async () => {
  const { journal, gameId, mapId, list } = await withMap();
  const other = await journal.maps.add(gameId, 'Cellar', sheet);
  for (const bringBack of [journal.maps.restore, (id: string) => journal.trash.restore('map', id)]) {
    await journal.maps.setHere(mapId, { x: 0.25, y: 0.5 });
    await journal.maps.remove(mapId);
    await bringBack(mapId);
    expect((await list()).map(({ here }) => here)).toEqual([{ x: 0.25, y: 0.5 }, null]);
    await journal.maps.remove(mapId);
    await journal.maps.setHere(other, { x: 0.75, y: 0.5 });
    await bringBack(mapId);
    expect((await list()).map(({ here }) => here)).toEqual([null, { x: 0.75, y: 0.5 }]);
  }
});

it('erases a game that has maps', async () => {
  const { journal, gameId, mapId, door } = await withMap();
  await journal.maps.addPin(mapId, { x: 0.25, y: 0.5 }, { kind: 'entry', id: door.id });
  await journal.games.remove(gameId);
  await journal.trash.erase('game', gameId);
  expect(await journal.photos.room()).toMatchObject({ count: 0 });
});

it('puts maps and pins in the backup', async () => {
  const { journal, mapId, placeId, list } = await withMap();
  await journal.maps.addPin(mapId, { x: 0.25, y: 0.5 }, { kind: 'place', id: placeId });
  const before = await list();
  const file = await journal.backup.create();
  await journal.maps.remove(mapId);
  expect((await journal.backup.preview(file)).comesBack).toBe('1 map');
  await journal.backup.restore(file);
  expect(await list()).toEqual(before);
  expect(await journal.games.findPhoto(before[0].pictureId)).toEqual(picture);
});

it('gives nothing away about what is hidden', async () => {
  const { journal, gameId, mapId, placeId, door, personId, list } = await withMap();
  await journal.maps.addPin(mapId, { x: 0.2, y: 0.2 }, { kind: 'place', id: placeId });
  await journal.maps.addPin(mapId, { x: 0.4, y: 0.4 }, { kind: 'entry', id: door.id });
  await journal.maps.addPin(mapId, { x: 0.6, y: 0.6 }, { kind: 'person', id: personId });
  const targets = async () => (await list())[0].pins.map(({ target }) => target.kind);

  // Hidden words keep their pin. A hidden whereabouts takes it away.
  await journal.hidden.set(gameId, 'entry', door.id, { parts: ['text'], label: null });
  expect(await targets()).toEqual(['place', 'entry', 'person']);
  await journal.hidden.set(gameId, 'entry', door.id, { parts: ['place'], label: null });
  await journal.hidden.set(gameId, 'person', personId, { parts: ['place'], label: null });
  expect(await targets()).toEqual(['place']);
  expect((await journal.maps.reveal(mapId))?.pins).toHaveLength(1);

  await journal.hidden.set(gameId, 'map', mapId, { parts: ['picture', 'name'], label: null });
  const [hidden] = await list();
  expect(hidden).toMatchObject({ name: 'Hidden map', pictureId: '', pins: [] });
  expect(JSON.stringify(await journal.search.records())).not.toContain('Town');
  expect((await journal.photos.stored()).pictures).toMatchObject([{ title: 'Hidden map', isHidden: true }]);
  expect(await journal.maps.reveal(mapId)).toMatchObject({ name: 'Town' });
  await journal.maps.remove(mapId);
  expect((await journal.trash.list())[0].title).toBe('Hidden map');
});

it('finds a map by its name', async () => {
  const { journal, mapId } = await withMap();
  expect(await journal.search.records()).toContainEqual(
    expect.objectContaining({ kind: 'map', id: mapId, title: 'Town' }),
  );
});

it('writes the search for a map from the game and the place', () => {
  expect(mapSearch('Lantern Hollow', ' East  Hall ')).toBe('Lantern Hollow East Hall map');
  expect(mapSearch('Lantern Hollow', '')).toBe('Lantern Hollow map');
  expect(mapSearch('Lantern Hollow', 'World Map')).toBe('Lantern Hollow World Map');
  expect(mapSearch('Lantern Hollow', 'Castle > Cellar')).toBe('Lantern Hollow Castle Cellar map');
  expect(isSmallMap({ width: 320, height: 240 })).toBe(true);
  expect(isSmallMap({ width: 400, height: 900 })).toBe(false);
});

it('keeps what is drawn, over a picture and on an empty sheet, and hides it with the map', async () => {
  const { journal, gameId, mapId, list } = await withMap();
  const drawn = await journal.maps.add(gameId, 'Cellar', sheet);
  const drawing = { across: 24, down: 32, shapes: [roomBetween([1, 1], [4, 4])] };
  await journal.maps.draw(mapId, drawing);
  await journal.maps.draw(drawn, drawing);
  expect((await list()).map((map) => map.drawing)).toEqual([drawing, drawing]);
  await journal.maps.draw(mapId, { ...drawing, shapes: [] });
  await journal.maps.cover(drawn, fullFog(sheetSize));
  await journal.hidden.set(gameId, 'map', drawn, { parts: ['picture'], label: null });
  expect(await list()).toMatchObject([{ drawing: null }, { drawing: null, fog: null, pictureId: '' }]);
  expect((await journal.maps.reveal(drawn))?.drawing).toEqual(drawing);
  await journal.close();
});

it('leaves out pins under the fog, and opens it where the player puts one', async () => {
  const { journal, mapId, placeId, door, list } = await withMap();
  const spot = { x: 0.5, y: 0.5 };
  await journal.maps.addPin(mapId, spot, { kind: 'place', id: placeId });
  await journal.maps.cover(mapId, fullFog(picture));
  expect((await list())[0].pins).toEqual([]);
  const pin = await journal.maps.addPin(mapId, { x: 0.1, y: 0.1 }, { kind: 'entry', id: door.id });
  expect((await list())[0].pins.map(({ id }) => id)).toEqual([pin]);
  await journal.maps.movePin(pin, { x: 0.9, y: 0.9 });
  const [{ fog, pins }] = await list();
  expect(pins).toHaveLength(1);
  expect(isExplored(fog, { x: 0.9, y: 0.9 })).toBe(true);
  await journal.maps.cover(mapId, rubFog(fog!, spot, 'open'));
  expect((await list())[0].pins).toHaveLength(2);
  await journal.close();
});
