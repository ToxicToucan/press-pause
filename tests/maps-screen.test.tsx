import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry, relatedOpenEntries } from '@/domain/journal/entry';
import { isExplored } from '@/domain/maps/fog';
import { emptyDrawing } from '@/domain/maps/drawing';
import { sheet, sheetSize } from '@/domain/maps/map';
import { stampAt, withStamp } from '@/domain/maps/stamps';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
const mockSearch = jest.fn();
const mockPaste = jest.fn();
jest.mock('@/state/pictures/photos', () => ({
  ...jest.requireActual('@/state/pictures/photos'),
  searchForPicture: (words: string) => mockSearch(words),
  pastePhoto: (longest: number) => mockPaste(longest),
}));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);
const picture = { data: 'QUJD', width: 400, height: 400 };

/** Gives the map a size, which only a real screen does by itself. */
async function layOut() {
  const map = await screen.findByTestId('map');
  await fireEvent(map.parent!, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 400 } },
  });
  return map;
}
const touch = (pageX: number, pageY: number) => ({ nativeEvent: { touches: [{ pageX, pageY }] } });

async function start() {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const map = await journal.maps.add(gameId, 'Town', picture);
  const door = await journal.entries.add({
    ...blankEntry,
    gameId,
    kind: 'discovery',
    text: 'Moon door',
    discoveryType: 'puzzle',
  });
  await journal.places.add(gameId, { name: 'Mill', parentId: null, notes: null });
  await journal.maps.addPin(map, { x: 0.25, y: 0.25 }, { kind: 'entry', id: door.id });
  return { journal, gameId, map, door };
}

it('opens a map from its tab, solves what a pin stands for, and moves the pin', async () => {
  const { journal, gameId, door } = await start();
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=place` });
  await press('Town, 1 pin');
  await layOut();
  await press(/^Moon door/);
  await press('Solved');
  expect(await screen.findByRole('button', { name: 'Open again' })).toBeTruthy();
  await press('Move the pin');
  const map = await screen.findByTestId('map');
  await fireEvent(map, 'responderGrant', touch(200, 200));
  await fireEvent(map, 'responderMove', touch(100, 200));
  await fireEvent(map, 'responderRelease', touch(100, 200));
  await press('Put it here');
  await waitFor(() => expect(screen.queryByText('Put it here')).toBeNull());
  await press(/^Open Moon door/);
  expect(app.getPathname()).toBe(`/game/${gameId}/read`);
  expect(await screen.findByRole('button', { name: 'Show it on Town' })).toBeTruthy();
  app.unmount();

  const after = await open();
  expect((await after.entries.find(door.id))?.doneAt).toBeTruthy();
  const [{ pins }] = await after.maps.list(gameId);
  // Twice as large as the screen, or less, so 100 points are at least an eighth of the map.
  expect(pins[0].x).toBeGreaterThan(0.25 + 0.12);
  expect(pins[0].y).toBeCloseTo(0.25);
  await after.close();
});

it('drops a pin by holding a spot, and one by button for something already written', async () => {
  const { journal, gameId, map: mapId } = await start();
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${mapId}` });
  const map = await layOut();
  await fireEvent(map, 'responderGrant', touch(300, 100));
  await press('Drop a pin here');
  // What is in the journal comes first, sorted by kind. The door has its pin already.
  const field = await screen.findByLabelText('Find in your journal');
  expect(app.getPathname()).toBe(`/game/${gameId}/pin`);
  expect(screen.queryByRole('button', { name: /^Moon door/ })).toBeNull();
  await fireEvent.changeText(field, 'Boat with no oars');
  expect(await screen.findByText('Nothing in your journal has that name yet.')).toBeTruthy();
  await press('+ Something new');
  expect((await screen.findByLabelText('What is it?')).props.value).toBe('Boat with no oars');
  await press('Drop the pin');
  expect(await screen.findByRole('button', { name: /^Boat with no oars/ })).toBeTruthy();

  await press('+ Pin');
  await press('Put it here');
  await press(/^Mill/);
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${gameId}/map`));
  expect(await screen.findByRole('button', { name: /^Mill/ })).toBeTruthy();
  app.unmount();

  const after = await open();
  const [{ pins }] = await after.maps.list(gameId);
  expect(pins.map(({ x, y, target }) => [x, y, target.kind])).toEqual([
    [0.25, 0.25, 'entry'],
    [0.75, 0.25, 'entry'],
    [0.5, 0.5, 'place'],
  ]);
  // The one that was there is used, not written again.
  expect(await after.places.list(gameId)).toHaveLength(1);
  // Without a kind it is a note.
  expect((await after.entries.list(gameId)).find(({ text }) => text === 'Boat with no oars')?.kind).toBe(
    'note',
  );
  await after.close();
});

it('moves a pin that is held and dragged, and only opens one that is held still', async () => {
  const { journal, gameId, map } = await start();
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${map}` });
  await layOut();
  const pin = async () => screen.findByRole('button', { name: /^Moon door/ });
  await fireEvent(await pin(), 'touchStart', touch(100, 100));
  await fireEvent(await pin(), 'longPress');
  await fireEvent(await pin(), 'touchEnd', touch(100, 100));
  expect(await screen.findByRole('button', { name: 'Open Moon door' })).toBeTruthy();

  await fireEvent(await pin(), 'touchStart', touch(100, 100));
  await fireEvent(await pin(), 'longPress');
  await fireEvent(await pin(), 'touchMove', touch(300, 200));
  await fireEvent(await pin(), 'touchEnd', touch(300, 200));
  expect(await screen.findByText('Moved the pin')).toBeTruthy();
  await app.unmount();
  const after = await open();
  const [{ pins }] = await after.maps.list(gameId);
  expect(pins.map(({ x, y }) => [x, y])).toEqual([[0.75, 0.5]]);
  await after.close();
});

it('draws a map from the pretend one, and Undo takes back one thing at a time', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=place` });
  expect(await screen.findByText('No map yet')).toBeTruthy();
  await press('Add a map');
  await press('Draw it');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${gameId}/map`));
  // The sheet is 300 by 400 in the middle of this screen.
  const map = await layOut();
  const drag = async (...points: [number, number][]) => {
    await fireEvent(map, 'responderGrant', touch(...points[0]));
    for (const point of points.slice(1)) await fireEvent(map, 'responderMove', touch(...point));
    await fireEvent(map, 'responderRelease', touch(...points.at(-1)!));
  };
  const pick = async (name: string) => fireEvent.press(await screen.findByRole('radio', { name }));
  // An empty sheet starts with rooms. A line around a space becomes one on the squares.
  await drag([64, 214], [100, 209], [138, 212], [141, 250], [137, 288], [98, 291], [61, 287], [62, 220]);
  // A tap is no room, and a second finger means the map should move.
  await drag([70, 30]);
  await fireEvent(map, 'responderGrant', touch(60, 60));
  await fireEvent(map, 'responderMove', touch(200, 200));
  await fireEvent(map, 'responderMove', {
    nativeEvent: {
      touches: [
        { pageX: 200, pageY: 200 },
        { pageX: 100, pageY: 100 },
      ],
    },
  });
  await fireEvent(map, 'responderRelease', touch(200, 200));
  await drag([140, 250], [190, 252], [240, 250]);
  await press('Undo');
  await pick('Pen');
  await drag([100, 100], [150, 120], [200, 100]);
  await pick('Erase');
  await drag([150, 119]);
  await press('Undo');
  await press('Erase all');
  await press('Undo');
  await press('Done');
  expect(await screen.findByRole('button', { name: '+ Pin' })).toBeTruthy();
  await app.unmount();

  const after = await open();
  const [saved] = await after.maps.list(gameId);
  expect(saved).toMatchObject({ name: 'Map', pictureId: 'sheet', fog: null });
  expect(saved.drawing!.shapes.map(({ kind }) => kind)).toEqual(['room', 'pen']);
  await after.close();
});

it('turns fog on around the pins, rubs it away, and takes it off again', async () => {
  const { journal, gameId } = await start();
  const cave = await journal.maps.add(gameId, 'Cave', sheet);
  await journal.maps.addPin(
    cave,
    { x: 0.5, y: 0.5 },
    { kind: 'place', id: (await journal.places.list(gameId))[0].id },
  );
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${cave}` });
  await press('Options');
  await press('Turn on fog');
  expect(await screen.findByRole('radio', { name: 'Rub away' })).toBeTruthy();
  const map = await layOut();
  await fireEvent(map, 'responderGrant', touch(200, 100));
  await fireEvent(map, 'responderRelease', touch(200, 100));
  await press('Done');
  // The player put that pin there, so it stays.
  expect(await screen.findByRole('button', { name: /^Mill/ })).toBeTruthy();
  const fogNow = async () => {
    const journalNow = await open();
    const found = (await journalNow.maps.list(gameId)).find(({ id }) => id === cave)!;
    await journalNow.close();
    return found.fog;
  };
  expect(isExplored(await fogNow(), { x: 0.5, y: 0.5 })).toBe(true);
  expect(isExplored(await fogNow(), { x: 0.05, y: 0.95 })).toBe(false);
  await press('Options');
  await press('Turn off fog');
  expect(await screen.findByText('Turned off the fog')).toBeTruthy();
  await app.unmount();
  expect(await fogNow()).toBeNull();
});

it('puts a new pin where the map opened, without moving it first', async () => {
  const { journal, gameId, map } = await start();
  const [{ pins }] = await journal.maps.list(gameId);
  await journal.close();
  const app = await renderRouter('./src/app', {
    initialUrl: `/game/${gameId}/map?map=${map}&pin=${pins[0].id}`,
  });
  await layOut();
  await press('+ Pin');
  await press('Put it here');
  await press(/^Mill/);
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${gameId}/map`));
  app.unmount();

  const after = await open();
  const [{ pins: saved }] = await after.maps.list(gameId);
  expect(saved.map(({ x, y }) => [x, y])).toEqual([
    [0.25, 0.25],
    [0.25, 0.25],
  ]);
  await after.close();
});

it('keeps a hidden map shut until it is asked for', async () => {
  const { journal, gameId, map } = await start();
  await journal.hidden.set(gameId, 'map', map, { parts: ['picture', 'name'], label: null });
  await journal.close();
  await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${map}` });
  expect(await screen.findByText('Hidden map')).toBeTruthy();
  expect(screen.queryByTestId('map')).toBeNull();
  await press('Show once');
  expect(await screen.findByTestId('map')).toBeTruthy();
});

it('looks on the web for a map of the place, and saves the picture the player copied', async () => {
  const { journal, gameId } = await start();
  const secret = await journal.places.add(gameId, { name: 'Sunken Throne', parentId: null, notes: null });
  await journal.hidden.set(gameId, 'place', secret, { parts: ['name'], label: null });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map-form` });
  await press('Search web for Lantern Hollow map');
  expect(mockSearch).toHaveBeenLastCalledWith('Lantern Hollow map');

  // Places from the journal are a tap away, but not one that gives something away.
  expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Mill' }));
  await press('Search web for Lantern Hollow Mill map');
  expect(mockSearch).toHaveBeenLastCalledWith('Lantern Hollow Mill map');

  mockPaste.mockResolvedValue({ data: 'QUJD', width: 300, height: 200 });
  await press('Paste a picture');
  expect(await screen.findByText(/This picture is small/)).toBeTruthy();
  mockPaste.mockResolvedValue({ data: 'QUJD', width: 1600, height: 900 });
  await press('Paste a picture');
  await waitFor(() => expect(screen.queryByText(/This picture is small/)).toBeNull());
  expect(mockPaste).toHaveBeenLastCalledWith(2400);
  await press('Save');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${gameId}/map`));
  await app.unmount();

  const after = await open();
  expect((await after.maps.list(gameId)).map(({ name }) => name)).toEqual(['Town', 'Mill']);
  await after.close();
});

it('keeps the name of a map when the app closes during the search', async () => {
  const { journal, gameId } = await start();
  await journal.close();
  const first = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map-form` });
  await fireEvent.changeText(await screen.findByLabelText('Which place or floor'), 'Castle 2F');
  await first.unmount();
  await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map-form` });
  expect(await screen.findByDisplayValue('Castle 2F')).toBeTruthy();
});

it('erases one room, tidies lines, and deletes the map from what a hold offers', async () => {
  const { journal, gameId } = await start();
  const cave = await journal.maps.add(gameId, 'Cave', sheet);
  const box = [0.1, 0.1, 0.4, 0.1, 0.4, 0.3, 0.1, 0.3, 0.1, 0.11];
  await journal.maps.draw(cave, {
    across: 24,
    down: 32,
    shapes: [
      { kind: 'room', x: 14, y: 20, width: 6, height: 6 },
      { kind: 'pen', points: box },
    ],
  });
  await journal.close();
  const drawn = async () => {
    const now = await open();
    const found = (await now.maps.list(gameId)).find(({ id }) => id === cave);
    await now.close();
    return found?.drawing?.shapes.map(({ kind }) => kind);
  };
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=place` });
  // The other maps are one tap away.
  await fireEvent.press(await screen.findByRole('radio', { name: 'Cave' }));
  await fireEvent(await screen.findByRole('button', { name: 'Cave' }), 'longPress');
  await press('Turn lines into rooms');
  expect(await screen.findByText('Turned the lines into rooms')).toBeTruthy();
  expect(await drawn()).toEqual(['room', 'room']);

  await press('Cave');
  const map = await layOut();
  await fireEvent(map, 'responderGrant', touch(50 + 300 * 0.7, 400 * 0.7));
  await press('Erase this room');
  expect(await screen.findByText('Erased the room')).toBeTruthy();
  expect(await drawn()).toEqual(['room']);
  await press('Options');
  await press('Erase drawing');
  expect(await screen.findByText('Erased the drawing')).toBeTruthy();
  expect(await drawn()).toBeUndefined();
  await press('Options');
  await press('Delete map');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${gameId}`));
  await press('Undo');
  expect(await screen.findByRole('radio', { name: 'Cave' })).toBeTruthy();
  await app.unmount();
});

it('shows a map on the journal, and waits in More while there is nothing', async () => {
  const { journal, gameId } = await start();
  const { id: other } = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}` });
  expect(await screen.findByRole('button', { name: 'Town, 1 pin' })).toBeTruthy();
  await press('Places, 1');
  expect(await screen.findByRole('button', { name: '+ Place' })).toBeTruthy();
  await app.unmount();
  await renderRouter('./src/app', { initialUrl: `/game/${other}` });
  await screen.findByRole('button', { name: '+ Note' });
  expect(screen.queryByText('No map yet')).toBeNull();
  await press('Open Maps, None yet');
  expect(await screen.findByText('No map yet')).toBeTruthy();
});

it('gets larger when a room is drawn past its edge, and Undo still works after', async () => {
  const { journal, gameId } = await start();
  const cave = await journal.maps.add(gameId, 'Cave', sheet);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${cave}&draw=1` });
  // The sheet is 300 by 400, from 50 to 350.
  const map = await layOut();
  const drag = async (...points: [number, number][]) => {
    await fireEvent(map, 'responderGrant', touch(...points[0]));
    for (const point of points.slice(1)) await fireEvent(map, 'responderMove', touch(...point));
    await fireEvent(map, 'responderRelease', touch(...points.at(-1)!));
  };
  const saved = async () => {
    const now = await open();
    const found = (await now.maps.list(gameId)).find(({ id }) => id === cave)!;
    await now.close();
    return found;
  };
  await drag([150, 100], [220, 100], [220, 160], [150, 160], [150, 102]);
  await drag([300, 200], [380, 200], [380, 280], [300, 280], [300, 202]);
  await screen.findByText(/^The map grew/);
  expect((await saved()).canvas).toMatchObject({ across: 32, left: 0 });
  expect((await saved()).drawing!.shapes).toHaveLength(2);
  await press('Undo');
  await press('Done');
  await screen.findByRole('button', { name: '+ Pin' });
  const { drawing } = await saved();
  expect(drawing).toMatchObject({ across: 32, down: 32, shapes: [{ kind: 'room', x: 8, y: 8 }] });
  await app.unmount();
});

it('writes on a map while drawing, keeps the stamp before it, and says what a door needs', async () => {
  const { journal, gameId } = await start();
  const cave = await journal.maps.add(gameId, 'Cave', sheet);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${cave}&draw=1` });
  // The sheet is 300 by 400, from 50 to 350.
  const map = await layOut();
  const tap = async (x: number, y: number) => {
    await fireEvent(map, 'responderGrant', touch(x, y));
    await fireEvent(map, 'responderRelease', touch(x, y));
  };
  const pick = async (name: string) => fireEvent.press(await screen.findByRole('radio', { name }));
  await pick('Stamps');
  await tap(200, 200);
  await pick('Text');
  await tap(150, 100);
  await fireEvent.changeText(await screen.findByLabelText('What should it say?'), 'Boss here');
  await press('Save');
  expect(await screen.findByText('Boss here')).toBeTruthy();
  // One more stamp must not take the words away again.
  await pick('Key');
  await tap(250, 300);
  await press('Done');
  await screen.findByRole('button', { name: '+ Pin' });
  await tap(200, 200);
  await pick('Locked');
  await press(/What does it need/);
  await fireEvent.changeText(await screen.findByLabelText('What does it need?'), 'Dragon key');
  await press('Save');
  expect(await screen.findByRole('button', { name: /Needs Dragon key/ })).toBeTruthy();
  const after = await open();
  const saved = (await after.maps.list(gameId)).find(({ id }) => id === cave)!;
  await after.close();
  expect(saved.drawing!.shapes).toMatchObject([
    { icon: 'door', state: 'locked', needs: 'Dragon key' },
    { kind: 'label', text: 'Boss here' },
    { icon: 'key' },
  ]);
  await app.unmount();
});

it('makes a new map from stairs, ready to draw, with the way back on it', async () => {
  const { journal, gameId } = await start();
  const cave = await journal.maps.add(gameId, 'Cave', sheet);
  const grid = emptyDrawing(sheetSize);
  await journal.maps.draw(cave, withStamp(grid, stampAt('stairs', grid, { x: 0.5, y: 0.5 })));
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${cave}` });
  const map = await layOut();
  await fireEvent(map, 'responderGrant', touch(200, 200));
  await fireEvent(map, 'responderRelease', touch(200, 200));
  await press('New map');
  await screen.findByText(/^Draw around a space/);
  // Drawing there right away must not take the stairs back away.
  await layOut();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Stamps' }));
  const floorMap = await screen.findByTestId('map');
  await fireEvent(floorMap, 'responderGrant', touch(100, 100));
  await fireEvent(floorMap, 'responderRelease', touch(100, 100));
  await press('Done');
  await screen.findByRole('button', { name: '+ Pin' });
  const after = await open();
  const maps = await after.maps.list(gameId);
  await after.close();
  const floor = maps.find(({ drawing }) =>
    drawing?.shapes.some((shape) => 'to' in shape && shape.to === cave),
  );
  expect(floor!.drawing!.shapes).toMatchObject([{ icon: 'stairs' }, { icon: 'door' }]);
  expect(maps.find(({ id }) => id === cave)!.drawing!.shapes).toMatchObject([
    { icon: 'stairs', to: floor!.id },
  ]);
  await app.unmount();
});

it('switches floors, adds one from stairs, and draws only on the one that shows', async () => {
  const { journal, gameId } = await start();
  const house = await journal.maps.add(gameId, 'House', sheet);
  const grid = emptyDrawing(sheetSize);
  await journal.maps.draw(house, withStamp(grid, stampAt('stairs', grid, { x: 0.5, y: 0.5 })));
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${house}` });
  const map = await layOut();
  expect(screen.queryByRole('radio', { name: 'Floor 1' })).toBeNull();
  await fireEvent(map, 'responderGrant', touch(200, 200));
  await fireEvent(map, 'responderRelease', touch(200, 200));
  await press('New floor above');
  expect(await screen.findByRole('radio', { name: 'Floor 2', checked: true })).toBeTruthy();
  // One floor at a time while drawing.
  expect(screen.queryByRole('radio', { name: 'All floors' })).toBeNull();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Stamps' }));
  await fireEvent(await screen.findByTestId('map'), 'responderGrant', touch(100, 100));
  await fireEvent(await screen.findByTestId('map'), 'responderRelease', touch(100, 100));
  await press('Done');
  // The stairs lead back down.
  await fireEvent.press(await screen.findByRole('radio', { name: 'All floors' }));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Floor 2' }));
  await fireEvent(await screen.findByTestId('map'), 'responderGrant', touch(200, 200));
  await fireEvent(await screen.findByTestId('map'), 'responderRelease', touch(200, 200));
  expect(await screen.findByRole('radio', { name: 'Floor 1', checked: true })).toBeTruthy();
  await app.unmount();
  const after = await open();
  const saved = (await after.maps.list(gameId)).find(({ id }) => id === house)!;
  await after.close();
  expect(saved.drawing!.shapes).toMatchObject([
    { icon: 'stairs', to: house, toFloor: 2 },
    { icon: 'stairs', to: house, toFloor: 1, floor: 2 },
    { icon: 'door', floor: 2 },
  ]);
});

it('turns the map, brings north to the top, and lets north be set', async () => {
  const { journal, gameId, map } = await start();
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${map}` });
  await layOut();
  await press('Turn the map right');
  expect(await screen.findByRole('button', { name: 'Compass. North is right' })).toBeTruthy();
  await press(/^Compass/);
  expect(await screen.findByRole('button', { name: 'Compass. North is up' })).toBeTruthy();
  // Up already, so it asks.
  await press(/^Compass/);
  await fireEvent.press(await screen.findByRole('radio', { name: 'North is left' }));
  expect(await screen.findByRole('button', { name: 'Compass. North is left' })).toBeTruthy();
  await press(/^Compass/);
  expect(await screen.findByRole('button', { name: 'Compass. North is up' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Set north')).toBeTruthy());
  await app.unmount();
  const after = await open();
  expect(await after.maps.list(gameId)).toMatchObject([{ north: 270, turn: 90 }]);
  await after.close();
});

it('opens the form of what a pin stands for right from its card', async () => {
  const { journal, gameId, map, door } = await start();
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${map}` });
  await layOut();
  await press(/^Moon door/);
  await press('Edit Moon door');
  expect(app.getPathname()).toBe(`/game/${gameId}/write`);
  expect(app.getSearchParams()).toMatchObject({ entry: door.id });
  await app.unmount();
});

it('offers a note on a new pin, keeps it with what the pin stands for, and never asks for one', async () => {
  const { journal, gameId, map: mapId } = await start();
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${mapId}` });
  const map = await layOut();
  await fireEvent(map, 'responderGrant', touch(300, 100));
  await press('Drop a pin here');
  await press('+ Something new');
  await fireEvent.changeText(await screen.findByLabelText('What is it?'), 'Boat with no oars');
  await press('Drop the pin');

  // The card of the new pin is open, and its note is the same form as everywhere.
  await press('Write a note about Boat with no oars');
  expect(app.getPathname()).toBe(`/game/${gameId}/write`);
  expect(await screen.findByText('About “Boat with no oars”')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Note text'), 'The ferryman has them');
  await press('Save');
  expect(await screen.findByText('1 note')).toBeTruthy();
  await press('Open Boat with no oars');
  expect(await screen.findByText('Note about this')).toBeTruthy();
  await press(/^The ferryman has them/);
  expect(await screen.findByText('What it’s about')).toBeTruthy();
  app.unmount();

  const after = await open();
  const entries = await after.entries.list(gameId);
  const boat = entries.find(({ text }) => text === 'Boat with no oars')!;
  const note = entries.find(({ text }) => text === 'The ferryman has them')!;
  expect(note).toMatchObject({ kind: 'note', sourceId: boat.id });
  // It is something the player knows, not something left to do.
  expect(relatedOpenEntries({ ...boat, kind: 'todo' }, entries)).toEqual([]);
  // Changing the note keeps what it is about.
  await after.entries.edit(note.id, { ...note, text: 'The ferryman lost them' });
  expect((await after.entries.find(note.id))?.sourceId).toBe(boat.id);
  await after.close();
});

it('fills in the place when a note is written from its pin, and leaves other pins alone', async () => {
  const { journal, gameId, map: mapId } = await start();
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map?map=${mapId}` });
  await layOut();
  // Nothing opens by itself on a map that was only looked at.
  expect(screen.queryByText('+ Note')).toBeNull();
  await press('+ Pin');
  await press('Put it here');
  await press(/^Mill/);
  await press('Write a note about Mill');
  await fireEvent.changeText(await screen.findByLabelText('Note text'), 'The wheel turns backwards');
  await press('Save');
  expect(await screen.findByText('1 note')).toBeTruthy();
  await press('Close');
  expect(screen.queryByText('+ Note')).toBeNull();
  app.unmount();

  const after = await open();
  const [note] = await after.entries.list(gameId);
  expect(note).toMatchObject({ text: 'The wheel turns backwards', place: 'Mill', sourceId: null });
  await after.close();
});

it('shows the map and floor the player was on last, back on the page of the game', async () => {
  const { journal, gameId } = await start();
  const house = await journal.maps.add(gameId, 'House', sheet);
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=place` });
  await press('Town, 1 pin');
  await layOut();
  await fireEvent.press((await screen.findAllByRole('radio', { name: 'House' })).at(-1)!);
  await waitFor(() => expect(app.getSearchParams().map).toBe(house));
  await act(async () => router.back());
  expect(await screen.findByRole('button', { name: 'House' })).toBeTruthy();

  // Picked in the box before, another map picked on its page still wins.
  await fireEvent.press(await screen.findByRole('radio', { name: 'Town' }));
  await press('Town, 1 pin');
  await layOut();
  await fireEvent.press((await screen.findAllByRole('radio', { name: 'House' })).at(-1)!);
  await waitFor(() => expect(app.getSearchParams().map).toBe(house));
  await act(async () => router.back());
  expect(await screen.findByRole('button', { name: 'House' })).toBeTruthy();
  app.unmount();
});
