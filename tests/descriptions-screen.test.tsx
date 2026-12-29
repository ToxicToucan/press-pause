/** Filling in descriptions for the whole library, against a made-up lookup server. */

import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import type { Game } from '@/domain/games/game';
import { parseAnswer, pickSame } from '@/domain/games/lookup';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));
const mockAwake = jest.fn(async (_: boolean) => undefined);
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: () => mockAwake(true),
  deactivateKeepAwake: () => mockAwake(false),
}));
jest.mock('@/config/app-info', () => {
  const { appInfo } = jest.requireActual('@/config/app-info');
  return { appInfo: { ...appInfo, lookupUrl: 'https://lookup.example' } };
});

const realFetch = global.fetch;
/** The titles that were asked for, and when. */
let asked: { title: string; at: number }[] = [];
let statuses: number[] = [];

const server: Record<string, object[]> = {
  Anchorfall: [{ id: 'igdb:1', title: 'Anchorfall', description: 'Ships sink.', publishers: ['Paper Moon'] }],
  Brackwater: [{ id: 'igdb:2', title: 'Brackwater' }],
  Cinder: [
    { id: 'igdb:3', title: 'Cinder', description: 'The first.' },
    { id: 'igdb:4', title: 'Cinder', description: 'The second.' },
  ],
  Dunes: [{ id: 'igdb:5', title: 'Dunes', description: 'Sand.', publishers: ['Paper Moon'] }],
};

beforeEach(() => {
  mockOpen.mockImplementation(async () => openNodeDriver(path()));
  asked = [];
  statuses = [];
  mockAwake.mockClear();
  global.fetch = (async (address: string) => {
    const title = new URL(address).searchParams.get('q')!;
    asked.push({ title, at: Date.now() });
    const status = statuses.shift() ?? 200;
    return { ok: status === 200, status, json: async () => ({ results: server[title] ?? [] }) };
  }) as unknown as typeof fetch;
});
afterEach(() => {
  global.fetch = realFetch;
});

const open = () => openJournal(openNodeDriver(path()), fakeTools());
const wait = (time: number) => act(async () => void (await jest.advanceTimersByTimeAsync(time)));

async function addGames() {
  const journal = await open();
  const ids: Record<string, string> = {};
  for (const title of ['Anchorfall', 'Brackwater', 'Cinder'])
    ids[title] = (await journal.games.add({ title })).id;
  ids.Dunes = (await journal.games.add({ title: 'Dunes', publisher: 'Mine' })).id;
  ids.Embers = (await journal.games.add({ title: 'Embers', description: 'My own words.' })).id;
  await journal.close();
  return ids;
}

it('fills in every game it is sure of, slowly, and lists the rest', async () => {
  const ids = await addGames();
  const app = await renderRouter('./src/app', { initialUrl: '/descriptions' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Look up 4 games' }));
  expect(await screen.findByText(/^Looking up 1 of 4: Anchorfall/)).toBeTruthy();
  for (let turn = 0; turn < 12; turn++) await wait(1_000);

  expect(await screen.findByText('Filled in 2 games.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Cinder' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Brackwater' })).toBeTruthy();
  // The screen stays on only while it works.
  expect(mockAwake.mock.calls).toEqual([[true], [false]]);
  expect(asked.map(({ title }) => title)).toEqual(['Anchorfall', 'Brackwater', 'Cinder', 'Dunes']);
  asked.slice(1).forEach(({ at }, index) => expect(at - asked[index].at).toBeGreaterThanOrEqual(2_400));
  await act(async () => app.unmount());

  const journal = await open();
  expect(await journal.games.findDescription(ids.Anchorfall)).toBe('Ships sink.');
  expect(await journal.games.findDescription(ids.Cinder)).toBe('');
  expect(await journal.games.findDescription(ids.Embers)).toBe('My own words.');
  expect((await journal.games.find(ids.Dunes))!.publisher).toBe('Mine');
  await journal.close();
});

it('rests when the server is busy, then goes on with the same game', async () => {
  await addGames();
  statuses = [429];
  const app = await renderRouter('./src/app', { initialUrl: '/descriptions' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Look up 4 games' }));
  await wait(50_000);
  expect(asked).toHaveLength(1);
  await wait(11_000);
  expect(asked.slice(0, 2).map(({ title }) => title)).toEqual(['Anchorfall', 'Anchorfall']);
  await act(async () => app.unmount());
});

it('stops when asked, when the page closes and when there is no answer', async () => {
  await addGames();
  const app = await renderRouter('./src/app', { initialUrl: '/descriptions' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Look up 4 games' }));
  await wait(500);
  await fireEvent.press(await screen.findByRole('button', { name: 'Stop' }));
  await wait(6_000);
  expect(asked).toHaveLength(1);

  statuses = [500];
  await fireEvent.press(await screen.findByRole('button', { name: 'Look up 3 games' }));
  await wait(500);
  expect(await screen.findByText(/^The lookup isn't answering/)).toBeTruthy();
  expect(asked).toHaveLength(2);

  await fireEvent.press(await screen.findByRole('button', { name: 'Look up 3 games' }));
  await wait(500);
  await act(async () => app.unmount());
  await jest.advanceTimersByTimeAsync(10_000);
  expect(asked).toHaveLength(3);
});

it('takes a game that was never looked up only when a single one fits', () => {
  const found = parseAnswer({
    results: [
      {
        id: 'igdb:1@japan',
        title: 'Cinder',
        year: 1994,
        releases: [{ platform: 'Super Famicom', year: 1994 }],
      },
      { id: 'igdb:1', title: 'Cinder', year: 1994, releases: [{ platform: 'Super Famicom', year: 1994 }] },
      { id: 'igdb:2', title: 'Cinder™', year: 2020, releases: [{ platform: 'PlayStation 4', year: 2020 }] },
      { id: 'igdb:3', title: 'Cinder II', year: 1996, releases: [] },
    ],
  });
  const game = { title: 'CINDER', officialTitle: null, lookupId: null, platform: null, releaseYear: null };
  const pick = (more: Partial<Game>) => pickSame(found, { ...game, ...more } as Game)?.id ?? null;
  expect(pick({})).toBeNull();
  expect(pick({ platform: 'PS4' })).toBe('igdb:2');
  expect(pick({ releaseYear: 1994 })).toBe('igdb:1@japan');
  expect(pick({ platform: 'PS4', releaseYear: 1994 })).toBeNull();
  expect(pick({ title: 'Cinder 2' })).toBeNull();
  // One that was looked up is never matched by its title.
  expect(pick({ lookupId: 'igdb:9' })).toBeNull();
  expect(pick({ lookupId: 'igdb:1@europe', title: 'Anything' })).toBe('igdb:1@japan');
});
