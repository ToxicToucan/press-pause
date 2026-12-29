import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { createCopyKeeper } from '@/storage/copies';
import { openJournal } from '@/storage/journal';

import { digest, fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
const mockKeeper = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('@/state/files/auto-copies', () => ({ autoCopies: () => mockKeeper() }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_: string, text: string) =>
    jest.requireActual('node:crypto').createHash('sha256').update(text).digest('hex'),
}));

const press = async (name: string | RegExp) =>
  fireEvent.press((await screen.findAllByRole('button', { name })).at(-1)!);

it('makes a copy, says what it would change, and deletes copies after asking', async () => {
  const folder = dirname(path());
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  const keeper = createCopyKeeper(
    {
      journal: path(),
      path: (name) => join(folder, name),
      open: async (name) => openNodeDriver(join(folder, name)),
      remove: (name) => rmSync(join(folder, name), { force: true }),
    },
    { now: () => new Date(), digest },
  );
  mockKeeper.mockReturnValue(keeper);
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  await journal.games.add({ title: 'Tidewatch' });
  await journal.close();

  const app = await renderRouter('./src/app', { initialUrl: '/backup' });
  await press('Make a copy now');
  expect(await screen.findByText('Made by you. 1 game, 0 notes')).toBeTruthy();
  await press(/Made by you/);
  expect(await screen.findByText('It matches your journal.')).toBeTruthy();
  await press('Cancel');
  await press('Delete these copies');
  await press('Delete the copies');
  await waitFor(() => expect(screen.queryByText('Made by you. 1 game, 0 notes')).toBeNull());
  expect(await keeper.list()).toEqual([]);
  await act(async () => app.unmount());
});
