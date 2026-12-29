import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import type { Game } from '@/domain/games/game';
import { findGames } from '@/domain/games/library';
import { search } from '@/domain/journal/search';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const mockOpen = jest.fn();
jest.mock('@/storage/expo-driver', () => ({ openExpoDriver: () => mockOpen() }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('node:crypto').randomUUID() }));

beforeEach(() => mockOpen.mockImplementation(async () => openNodeDriver(path())));

/** Forty games, of which the first is being played. */
async function library(playing = 1) {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const ids: Record<string, string> = {};
  const titles = [
    "Lantern's Hollow",
    'Tidewatch',
    ...Array.from({ length: 38 }, (_, at) => `Made Up ${at + 1}`),
  ];
  for (const [at, title] of titles.entries()) {
    ids[title] = (await journal.games.add({ title })).id;
    if (at < playing) await journal.games.setStatus(ids[title], { playState: 'playing' });
  }
  await journal.close();
  return ids;
}

const button = async (name: string | RegExp) => (await screen.findAllByRole('button', { name })).at(-1)!;
const press = async (name: string | RegExp) => fireEvent.press(await button(name));
const find = async (typed: string) =>
  fireEvent.changeText((await screen.findAllByPlaceholderText('Find a game')).at(-1)!, typed);
const isGone = (name: RegExp) => waitFor(() => expect(screen.queryByRole('button', { name })).toBeNull());

const gamesCalled = (...titles: string[]) =>
  titles.map((title, at) => ({ id: String(at), title, officialTitle: null })) as unknown as Game[];

it('finds games without their signs and accents, with the ones that start that way first', () => {
  const games = gamesCalled('Return to Café Tide', 'Tide', "Lantern's Hollow", 'Spider-Moth');
  const titles = (typed: string) => findGames(games, typed).map(({ title }) => title);
  expect(titles('tide')).toEqual(['Tide', 'Return to Café Tide']);
  expect(titles('cafe return')).toEqual(['Return to Café Tide']);
  expect(titles('lanterns hol')).toEqual(["Lantern's Hollow"]);
  expect(titles('spidermoth')).toEqual(['Spider-Moth']);
  expect(titles('dragon')).toEqual([]);
  expect(titles(' ')).toHaveLength(4);
  const records = games.map(({ id, title }) => ({
    kind: 'game' as const,
    id,
    gameId: id,
    title,
    texts: [],
    at: '',
  }));
  for (const typed of ['tide', 'cafe return', 'lanterns hol', 'lantern’s', 'spidermoth'])
    expect(search(records, typed).map(({ title }) => title)).toEqual(titles(typed));
});

it('finds a game for a note in Quick add', async () => {
  const ids = await library();
  const app = await renderRouter('./src/app', { initialUrl: '/inbox' });
  await press('Find a game');
  expect(await button(/^Made Up/)).toBeTruthy();
  // The one in the row is found as well.
  await find('lanterns');
  await isGone(/^Made Up/);
  expect(await button(/^Lantern's Hollow/)).toBeTruthy();
  await find('zzz');
  expect(await screen.findByText('No game has that in its name.')).toBeTruthy();
  await find('tide');
  await press(/^Tidewatch/);
  expect(await screen.findByRole('radio', { name: 'Tidewatch', checked: true })).toBeTruthy();
  await fireEvent.changeText((await screen.findAllByLabelText('Note'))[0], 'Ring the bell');
  await press('Save');
  await press('Open: Saved to Tidewatch, General');
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${ids.Tidewatch}/read`));
});

it('finds a game in the row over the words too', async () => {
  await library();
  await renderRouter('./src/app', { initialUrl: '/inbox' });
  await fireEvent((await screen.findAllByLabelText('Note'))[0], 'focus');
  await press('Game, No game yet');
  expect(screen.getAllByRole('radio', { name: /^Made Up/ }).length).toBeLessThan(25);
  await find('made up 7');
  await waitFor(() => expect(screen.queryByRole('radio', { name: 'Made Up 9' })).toBeNull());
  await fireEvent.press(screen.getAllByRole('radio', { name: 'Made Up 7' }).at(-1)!);
  expect(await button('Game, Made Up 7')).toBeTruthy();
  expect(screen.queryByPlaceholderText('Find a game')).toBeNull();
});

it('keeps the row short when many games are being played, and the list has them all', async () => {
  await library(12);
  await renderRouter('./src/app', { initialUrl: '/inbox' });
  await button('Find a game');
  expect(screen.getAllByRole('radio')).toHaveLength(7);
  await press('Find a game');
  await press(/^Lantern's Hollow/);
  expect(await screen.findByRole('radio', { name: "Lantern's Hollow", checked: true })).toBeTruthy();
});

it('goes from Home straight to the game', async () => {
  const ids = await library();
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await press('Search your journal');
  await fireEvent.changeText(await screen.findByLabelText('Search your journal'), 'made up 38');
  await press(/^Made Up 38/);
  await waitFor(() => expect(app.getPathname()).toBe(`/game/${ids['Made Up 38']}`));
  await act(async () => app.unmount());
});
