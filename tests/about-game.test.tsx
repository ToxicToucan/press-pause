import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { search } from '@/domain/journal/search';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

jest.mock('@/config/app-info', () => {
  const { appInfo } = jest.requireActual('@/config/app-info');
  return { appInfo: { ...appInfo, lookupUrl: 'https://lookup.example' } };
});

const realFetch = global.fetch;
/** Stands in for the lookup server. */
const answer = jest.fn();
beforeEach(() => {
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  answer.mockReset();
  global.fetch = (async (address: string) => ({
    ok: true,
    json: async () => ({ results: answer(address) }),
  })) as unknown as typeof fetch;
});
afterEach(() => {
  global.fetch = realFetch;
});

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(400)));
const known = {
  id: 'igdb:7',
  title: 'Tidewatch',
  description: 'A town that waits for the tide.',
  developers: ['Made-up Works'],
  publishers: ['Paper Moon'],
  players: '1-2',
};

it('gets the description of a game that was looked up before there were any', async () => {
  let journal = await open();
  const { id } = await journal.games.add({ title: 'Tide', officialTitle: 'Tidewatch', developer: 'Mine' });
  await journal.games.setLookup(id, 'igdb:7@japan');
  await journal.close();
  answer.mockReturnValue([{ id: 'igdb:1', title: 'Tidewatch', description: 'Wrong one' }, known]);

  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await fireEvent.press(await screen.findByRole('button', { name: /^Open Details/ }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Look up a description' }));
  await settle();
  expect(await screen.findByText(known.description)).toBeTruthy();
  expect(answer).toHaveBeenCalledWith(expect.stringMatching(/q=Tidewatch$/));
  await act(async () => app.unmount());

  journal = await open();
  // What the player wrote stays, and lists of games don't carry the long text.
  const game = (await journal.games.find(id))!;
  expect(game).toMatchObject({ developer: 'Mine', publisher: 'Paper Moon', players: '1-2' });
  expect(game).not.toHaveProperty('description');
  const found = search(await journal.search.records(), 'paper moon');
  expect(found.map((record) => record.id)).toEqual([id]);
  // Changing something else, as an Excel list does, leaves the description alone.
  await journal.games.edit(id, { ...game, title: 'Tides' });
  expect(await journal.games.findDescription(id)).toBe(known.description);
  await journal.games.edit(id, { ...game, description: ' ' });
  expect(await journal.games.findDescription(id)).toBe('');
  await journal.close();
});

it('asks which game it is instead of guessing', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  await journal.close();
  answer.mockReturnValue([known, { ...known, id: 'igdb:8' }]);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}` });
  await fireEvent.press(await screen.findByRole('button', { name: /^Open Details/ }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Look up a description' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Pick the game' }));
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}/edit`));
  await act(async () => app.unmount());
});

it('fills in the form, keeps the copy the player has, and shows it on the back of the box', async () => {
  const journal = await open();
  const { id } = await journal.games.add({
    title: 'Tidewatch',
    platform: 'Game Boy',
    releaseYear: 1994,
    genre: 'mystery',
  });
  await journal.close();
  answer.mockReturnValue([
    {
      ...known,
      genre: 'puzzle',
      year: 1990,
      releases: [
        { platform: 'NES', year: 1990 },
        { platform: 'PC', year: 1991 },
      ],
    },
  ]);
  const app = await renderRouter('./src/app', { initialUrl: `/game/${id}/edit` });
  await fireEvent.press(await screen.findByRole('button', { name: 'Look it up' }));
  await fireEvent.press(await screen.findByRole('button', { name: /^Tidewatch, / }));
  await fireEvent.changeText(await screen.findByLabelText('Players'), '1');
  await fireEvent.press(screen.getAllByRole('button', { name: 'Save' }).at(-1)!);
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${id}`));
  await act(async () => app.unmount());

  const after = await open();
  expect(await after.games.find(id)).toMatchObject({
    platform: 'Game Boy',
    releaseYear: 1994,
    genre: 'mystery',
    developer: 'Made-up Works',
    players: '1',
  });
  await after.close();

  const home = await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press((await screen.findAllByRole('button', { name: /^Tidewatch/ })).at(-1)!);
  await fireEvent.press(await screen.findByRole('button', { name: 'Flip it to the back of the box' }));
  await settle();
  expect(await screen.findByText(known.description)).toBeTruthy();
  expect(screen.getByText('Made by Made-up Works\u00a0· Published by Paper Moon')).toBeTruthy();
  await act(async () => home.unmount());
});
