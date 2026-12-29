import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import type { SqlDriver } from '@/storage/database';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

/** A phone that is busy: a save waits until it is let go, or fails. */
const storage = { save: Promise.resolve(), asked: [] as string[] };

beforeEach(async () => {
  storage.save = Promise.resolve();
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  for (const title of ['Tidewatch', 'Glass Orchard', 'Moss Signal', 'Lantern Bay']) {
    const { id } = await journal.games.add({ title });
    await journal.games.setStatus(id, { playState: title === 'Tidewatch' ? 'beaten' : 'playing' });
  }
  await journal.settings.set('closedBoxes', 'library.beaten');
  await journal.close();
  mockOpen.mockImplementation(async (): Promise<SqlDriver> => {
    const driver = openNodeDriver(path());
    return {
      ...driver,
      exec: async (sql) => {
        if (sql === 'BEGIN IMMEDIATE') await storage.save;
        return driver.exec(sql);
      },
      all: (sql, params) => {
        storage.asked.push(`${sql} ${params.join()}`);
        return driver.all(sql, params);
      },
    };
  });
});

const openBeaten = () => screen.findByRole('button', { name: 'Open Beaten' });

it('opens a shelf under the finger, before the save is done', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  const button = await openBeaten();
  let letGo = () => undefined as void;
  storage.save = new Promise((resolve) => (letGo = resolve));
  await act(async () => fireEvent.press(button));
  expect(screen.getByText('Tidewatch')).toBeTruthy();
  letGo();
  await act(async () => app.unmount());
  const after = await openJournal(openNodeDriver(path()), fakeTools());
  expect(await after.settings.get('closedBoxes')).toBe('');
  await after.close();
});

it('shuts it again when that could not be saved', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  const button = await openBeaten();
  storage.save = Promise.reject(new Error('The disk is full.'));
  storage.save.catch(() => undefined);
  await act(async () => fireEvent.press(button));
  expect(await screen.findByText("That didn't save")).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Tidewatch')).toBeNull());
  storage.save = Promise.resolve();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Try again' })));
  expect(await screen.findByText('Tidewatch')).toBeTruthy();
  await act(async () => app.unmount());
});

it('reads a setting once after a save, however many covers ask for it', async () => {
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await openBeaten();
  await act(async () => undefined);
  storage.asked = [];
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'View' })));
  await act(async () => fireEvent.press(screen.getByRole('checkbox', { name: 'List' })));
  const asked = storage.asked.filter((question) => question.endsWith(' coverGlow'));
  // Once for the save, and once more for the rows that took the place of the covers.
  expect(asked.length).toBeLessThanOrEqual(2);
  await act(async () => app.unmount());
});
