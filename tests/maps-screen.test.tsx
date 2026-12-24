import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { blankEntry } from '@/domain/entry';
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
  expect(await screen.findByRole('button', { name: 'Open again' })).toBeTruthy();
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
  const field = await screen.findByLabelText("What's here?");
  expect(app.getPathname()).toBe(`/game/${gameId}/pin`);
  await fireEvent.changeText(field, 'Boat with no oars');
  await press('Save');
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
  await after.close();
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
