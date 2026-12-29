import { parseReleaseYear } from '@/domain/games/game';
import {
  describeLibrary,
  filterGames,
  likelyDuplicates,
  sortGames,
  toShelves,
  usefulFilters,
  type LibrarySort,
} from '@/domain/games/library';
import { openJournal } from '@/storage/journal';
import { migrations } from '@/storage/migrations';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const titles = (games: { title: string }[]) => games.map((game) => game.title);

it('keeps details, status and picture after a restart', async () => {
  const first = await open('a');
  const { id } = await first.games.add({ title: 'Lantern Hollow' });
  await first.games.edit(id, {
    title: 'Lamp game',
    officialTitle: 'Lantern Hollow',
    platform: ' PS2 ',
    region: 'Japan',
    releaseYear: 2004,
    ownership: 'borrowed',
    genre: 'horror',
  });
  await first.games.setStatus(id, { playState: 'playing', favorite: true });
  await first.games.setPictures(id, { cover: 'peaks.light.m' });
  const saved = await first.games.find(id);
  await first.close();

  const second = await open('b');
  expect(await second.games.find(id)).toEqual(saved);
  expect(saved).toMatchObject({
    title: 'Lamp game',
    platform: 'PS2',
    releaseYear: 2004,
    genre: 'horror',
    cover: 'peaks.light.m',
    playState: 'playing',
    favorite: true,
  });
  await second.close();
});

it('leaves a beaten, borrowed game on Want to buy without starting a journal', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Tidewatch', ownership: 'borrowed' });
  await journal.games.setStatus(id, { wantsToBuy: true });
  await journal.games.setStatus(id, { playState: 'beaten' });
  const games = await journal.games.list();
  expect(titles(filterGames(games, 'wantToBuy'))).toEqual(['Tidewatch']);
  expect(titles(filterGames(games, 'beaten'))).toEqual(['Tidewatch']);
  expect(games[0].ownership).toBe('borrowed');
  await journal.close();

  const driver = openNodeDriver(path());
  expect(await driver.all('SELECT id FROM playthroughs', [])).toEqual([]);
  await driver.close();
});

it('hides an archived game until it comes back, with its status intact', async () => {
  const journal = await open();
  const { id } = await journal.games.add({ title: 'Emberfall' });
  await journal.games.setStatus(id, { playState: 'onHold', archived: true });
  const archived = await journal.games.list();
  expect(filterGames(archived, 'all')).toEqual([]);
  expect(filterGames(archived, 'onHold')).toEqual([]);
  expect(titles(filterGames(archived, 'archived'))).toEqual(['Emberfall']);

  await journal.games.setStatus(id, { archived: false });
  expect(titles(filterGames(await journal.games.list(), 'onHold'))).toEqual(['Emberfall']);
  await journal.close();
});

it('counts each filter and hides the empty ones', async () => {
  const journal = await open();
  const one = await journal.games.add({ title: 'One' });
  await journal.games.add({ title: 'Two' });
  await journal.games.setStatus(one.id, { playState: 'playing', favorite: true });
  const counts = usefulFilters(await journal.games.list(), 'beaten').map(({ id, count }) => [id, count]);
  expect(counts).toEqual([
    ['all', 2],
    ['playing', 1],
    ['notStarted', 1],
    ['beaten', 0],
    ['favorites', 1],
    ['unrated', 2],
  ]);
  await journal.close();
});

it('points out likely duplicates and still keeps both', async () => {
  const journal = await open();
  await journal.games.add({ title: 'Pokémon: Red', platform: 'Game Boy' });
  await journal.games.add({ title: 'Pokémon Blue' });
  const games = await journal.games.list();
  expect(titles(likelyDuplicates(games, ['pokemon red']))).toEqual(['Pokémon: Red']);
  expect(likelyDuplicates(games, ['', null])).toEqual([]);
  await journal.games.add({ title: 'Pokémon: Red', platform: '3DS' });
  expect((await journal.games.list()).filter(({ title }) => title === 'Pokémon: Red')).toHaveLength(2);
  await journal.close();
});

it('refuses a bad year and changes nothing', async () => {
  expect(parseReleaseYear(' 2004 ')).toBe(2004);
  expect(parseReleaseYear('')).toBeNull();
  expect(() => parseReleaseYear('04')).toThrow('four digits');
  const journal = await open();
  const game = await journal.games.add({ title: 'Moss' });
  await expect(journal.games.edit(game.id, { title: ' ' })).rejects.toThrow('title');
  expect(await journal.games.find(game.id)).toEqual(game);
  await journal.close();
});

it('upgrades the journal from the first test builds', async () => {
  const driver = openNodeDriver(path());
  await driver.exec(`
    ${migrations.slice(0, 3).join('\n')}
    INSERT INTO games (id, title, created_at, updated_at) VALUES ('old', 'Lantern Hollow', '2026', '2026');
    INSERT INTO editions (id, game_id, created_at, updated_at) VALUES ('e', 'old', '2026', '2026');
    PRAGMA user_version = 3;
  `);
  await driver.close();
  const journal = await open();
  expect(await journal.games.find('old')).toMatchObject({ title: 'Lantern Hollow', playState: 'notStarted' });
  await journal.games.setStatus('old', { playState: 'playing' });
  expect((await journal.games.find('old'))?.playState).toBe('playing');
  await journal.close();
});

describe('order', () => {
  it('puts each game on one shelf, playing first, and leaves out empty shelves', async () => {
    const journal = await open();
    for (const [title, playState] of [
      ['Marrow Peak', 'beaten'],
      ['Hill 9', 'notStarted'],
      ['Saltroad', 'playing'],
      ['Tidewatch', 'onHold'],
    ] as const) {
      const { id } = await journal.games.add({ title });
      await journal.games.setStatus(id, { playState });
    }
    const shelves = toShelves(await journal.games.list());
    expect(shelves.map(({ state }) => state)).toEqual(['playing', 'onHold', 'notStarted', 'beaten']);
    expect(shelves.flatMap(({ games }) => games)).toHaveLength(4);
    await journal.close();
  });

  it('sorts by title without its article, and puts unknown values last', async () => {
    const journal = await open();
    const add = async (title: string) => (await journal.games.add({ title })).id;
    const quiet = await add('The Quiet Line');
    const bell = await add('A Bell for Ash');
    const copper = await add('Copper & Moss');
    await add('a-ha'); // Not an article.
    await journal.games.setStatus(quiet, { rating: { score: 60, as: 'stars' }, overall: 0 });
    await journal.games.setStatus(copper, { rating: { score: 90, as: 'stars' } });
    await journal.playTime.start(bell);
    await journal.playTime.pause(bell);
    const sorted = async (sort: LibrarySort) => titles(sortGames(await journal.games.list(), sort));
    expect(await sorted('title')).toEqual(['a-ha', 'A Bell for Ash', 'Copper & Moss', 'The Quiet Line']);
    expect(await sorted('rating')).toEqual(['Copper & Moss', 'The Quiet Line', 'a-ha', 'A Bell for Ash']);
    // 0% is something the player said, so it beats knowing nothing.
    expect((await sorted('percent'))[0]).toBe('The Quiet Line');
    expect((await sorted('lastPlayed'))[0]).toBe('A Bell for Ash');
    expect((await sorted('added'))[0]).toBe('a-ha');
    await journal.close();
  });

  it('adds up the same play time as the game page', async () => {
    const journal = await open();
    const { id } = await journal.games.add({ title: 'Saltroad' });
    await journal.playTime.setTotal(id, 95);
    expect(await journal.games.find(id)).toMatchObject({ playMinutes: 95 });
    await journal.close();
  });
});

it('says how many games there are in each state, and leaves out what there is none of', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const states = ['playing', 'playing', 'onHold', 'beaten', 'notStarted'] as const;
  for (const [index, playState] of states.entries()) {
    const { id } = await journal.games.add({ title: `Game ${index}` });
    await journal.games.setStatus(id, { playState });
  }
  const games = await journal.games.list();
  expect(describeLibrary(games, 3)).toBe('2 playing, 1 on hold, 1 beaten');
  expect(describeLibrary(games, 4)).toBe('2 playing, 1 on hold, 1 beaten, 1 not started');
  expect(describeLibrary([], 3)).toBe('0 games');
  await journal.close();
});
