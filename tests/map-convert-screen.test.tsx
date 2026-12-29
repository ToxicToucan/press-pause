import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { gridOn, growDrawing } from '@/domain/maps/canvas';
import type { Pixels } from '@/domain/maps/map-reader';
import { readSheet, sheet } from '@/domain/maps/map';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
const mockRead = jest.fn();
jest.mock('@/state/pictures/map-pixels', () => ({ readPixels: () => mockRead() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

/** Two rooms of 5 by 5 squares with a hallway, on black. */
function twoRooms(): Pixels {
  const [side, width, height] = [20, 400, 200];
  const data = new Uint8Array(width * height * 4);
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const [x, y] = [Math.floor(px / side), Math.floor(py / side)];
      const isRoom = y >= 2 && y < 7 && ((x >= 2 && x < 7) || (x >= 13 && x < 18));
      const isHallway = y === 4 && x >= 7 && x < 13;
      data.set(isRoom || isHallway ? [150, 160, 190, 255] : [10, 10, 14, 255], (py * width + px) * 4);
    }
  }
  return { width, height, data };
}

async function start() {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const map = await journal.maps.add(gameId, 'Cellar', { data: 'QUJD', width: 400, height: 200 });
  const drawn = await journal.maps.add(gameId, 'Town', sheet);
  await journal.close();
  return { gameId, map, drawn };
}

const saved = async (gameId: string) => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const maps = await journal.maps.list(gameId);
  await journal.close();
  return maps;
};
const button = (name: string) => screen.findByRole('button', { name });

it('saves the rooms of a picture as a new map, and leaves the picture alone', async () => {
  const { gameId, map } = await start();
  mockRead.mockResolvedValue(twoRooms());
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map-convert?map=${map}` });
  const save = await button('Save as a new map');
  await waitFor(() => expect(save).toBeEnabled());
  await fireEvent.press(save);
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${gameId}/map`));
  const maps = await saved(gameId);
  const made = maps.find(({ name }) => name === 'Cellar, drawn')!;
  expect(made.drawing).toMatchObject({ across: 20, down: 10 });
  // The map tools ask for its squares, which are fewer than a map of this size gets by itself.
  expect(gridOn(readSheet(made.pictureId)!, made.canvas)).toEqual({ across: 20, down: 10 });
  expect(made.drawing!.shapes.flatMap((shape) => ('cells' in shape ? shape.cells : []))).toHaveLength(56);
  expect(maps.find(({ id }) => id === map)).toMatchObject({ name: 'Cellar', drawing: null });
  app.unmount();
});

it('grows past its edge with the same squares', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Lantern Hollow' });
  const drawing = {
    across: 20,
    down: 10,
    shapes: [{ kind: 'area' as const, cells: [[0, 4] as [number, number]] }],
  };
  const map = await journal.maps.add(id, 'Cellar', 'sheet:480x240', drawing);
  const by = { left: 8, top: 0, right: 0, bottom: 0 };
  await journal.maps.grow(map, by, growDrawing(drawing, by));
  const [grown] = await journal.maps.list(id);
  await journal.close();
  expect(grown.canvas).toEqual({ across: 28, down: 10, left: 8, top: 0, wide: 20, tall: 10 });
  expect(grown.drawing).toMatchObject({ across: 28, down: 10, shapes: [{ cells: [[8, 4]] }] });
});

it('lets a color be left out, or put on another floor', async () => {
  const { gameId, map } = await start();
  mockRead.mockResolvedValue(twoRooms());
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map-convert?map=${map}` });
  await fireEvent.press(await button('blue, Floor 1'));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Leave out' }));
  expect(await button('Save as a new map')).toBeDisabled();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Floor 2' }));
  await button('blue, Floor 2');
  await fireEvent.press(await button('Save as a new map'));
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${gameId}/map`));
  const made = (await saved(gameId)).find(({ name }) => name === 'Cellar, drawn')!;
  expect(made.drawing!.shapes.map(({ floor }) => floor)).toEqual(made.drawing!.shapes.map(() => 2));
  app.unmount();
});

it('takes taps, and starts empty when only taps count', async () => {
  const { gameId, map } = await start();
  mockRead.mockResolvedValue(twoRooms());
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map-convert?map=${map}` });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save as a new map' })).toBeEnabled());
  await fireEvent.press(await screen.findByRole('checkbox', { name: 'Only my taps' }));
  expect(await button('Save as a new map')).toBeDisabled();
  const area = await screen.findByTestId('map');
  await fireEvent(area.parent!, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 200 } },
  });
  const touch = { nativeEvent: { touches: [{ pageX: 90, pageY: 90 }] } };
  await fireEvent(area, 'responderGrant', touch);
  await fireEvent(area, 'responderRelease', touch);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save as a new map' })).toBeEnabled());
  await fireEvent.press(await button('Undo tap'));
  expect(await button('Save as a new map')).toBeDisabled();
  app.unmount();
});

it('says so when there is no picture, or it can not be read', async () => {
  const { gameId, map, drawn } = await start();
  const app = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map-convert?map=${drawn}` });
  expect(await screen.findByText(/There is no picture of a map here/)).toBeTruthy();
  app.unmount();
  mockRead.mockRejectedValue(new Error('broken'));
  const other = await renderRouter('./src/app', { initialUrl: `/game/${gameId}/map-convert?map=${map}` });
  expect(await screen.findByText(/can't be read as a map/)).toBeTruthy();
  other.unmount();
});
