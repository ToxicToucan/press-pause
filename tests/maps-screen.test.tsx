import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry } from '@/domain/entry';
import { isExplored } from '@/domain/fog';
import { sheet } from '@/domain/map';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
const mockSearch = jest.fn();
const mockPaste = jest.fn();
jest.mock('@/state/photos', () => ({
  ...jest.requireActual('@/state/photos'),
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

it('opens a map from Places, solves what a pin stands for, and moves the pin', async () => {
  const { journal, gameId, door } = await start();
  await journal.close();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}?tab=place` });
  await press('Town, 1 pin');
  await layOut();
  await press(/^Moon door/);
  await press('Solved');
  expect(await screen.findByRole('button', { name: 'Reopen' })).toBeTruthy();
  await press('Move the pin');
  const map = await screen.findByTestId('map');
  await fireEvent(map, 'responderGrant', touch(200, 200));
  await fireEvent(map, 'responderMove', touch(100, 200));
  await fireEvent(map, 'responderRelease', touch(100, 200));
  await press('Put it here');
  await waitFor(() => expect(screen.queryByText('Put it here')).toBeNull());
  await press(/^Open Moon door/);
  expect(app.getPathname()).toBe(`/game/${gameId}/write`);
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
  // The sheet is 300 by 400 in the middle of this screen once all of it shows.
  const map = await layOut();
  await press('Zoom out');
  await press('Zoom out');
  const drag = async (...points: [number, number][]) => {
    await fireEvent(map, 'responderGrant', touch(...points[0]));
    for (const point of points.slice(1)) await fireEvent(map, 'responderMove', touch(...point));
    await fireEvent(map, 'responderRelease', touch(...points.at(-1)!));
  };
  const pick = async (name: string) => fireEvent.press(await screen.findByRole('radio', { name }));
  await drag([100, 100], [150, 120], [200, 100]);
  await pick('Room');
  await drag([60, 210], [140, 290]);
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
  await pick('Path');
  await drag([140, 250], [240, 250]);
  await press('Undo');
  await pick('Erase');
  await drag([150, 119]);
  await press('Undo');
  await press('Done');
  expect(await screen.findByRole('button', { name: '+ Pin' })).toBeTruthy();
  await app.unmount();

  const after = await open();
  const [saved] = await after.maps.list(gameId);
  expect(saved).toMatchObject({ name: 'Map', pictureId: 'sheet', fog: null });
  expect(saved.drawing!.shapes.map(({ kind }) => kind)).toEqual(['pen', 'room']);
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
  await press('Edit');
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
  await press('Edit');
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
