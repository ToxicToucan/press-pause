import { today } from '@/domain/basics/dates';
import { filterGames, upNext } from '@/domain/games/library';
import { toYears } from '@/domain/games/year';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();

async function withGames(...titles: string[]) {
  const driver = openNodeDriver(path());
  const journal = await openJournal(driver, fakeTools());
  const ids: string[] = [];
  for (const title of titles) ids.push((await journal.games.add({ title })).id);
  /** Everything about the games that a change here could touch. */
  const look = async () =>
    (await journal.games.list())
      .map(({ id, playState, finishedOn, favorite, queuePosition, archivedAt, collectionIds }) => ({
        id,
        playState,
        finishedOn,
        favorite,
        queuePosition,
        archivedAt,
        collectionIds: [...collectionIds].sort(),
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
  return { driver, journal, ids, look };
}

it('gives many games a play state, and each its own back', async () => {
  const { journal, ids, look } = await withGames('A', 'B', 'C', 'D');
  const { games, many } = journal;
  await games.setStatus(ids[0], { playState: 'playing' });
  await games.setStatus(ids[1], { playState: 'onHold' });
  await games.setStatus(ids[2], { playState: 'beaten', finishedOn: '2020-05-04' });
  const before = await look();
  const changes = await games.listStateChanges();

  const undo = await many.change(ids.slice(0, 3), { playState: 'dropped' });
  expect((await look()).map(({ playState }) => playState)).toEqual([
    'dropped',
    'dropped',
    'dropped',
    'notStarted',
  ]);
  await undo();
  expect(await look()).toEqual(before);
  expect(await games.listStateChanges()).toEqual(changes);
});

it('leaves Finished on empty, and out of Your year, when many are marked beaten', async () => {
  const { journal, ids } = await withGames('A', 'B', 'C');
  const { games, many, years } = journal;
  for (const id of ids) await games.setStatus(id, { playState: 'onHold' });
  await many.change(ids.slice(0, 2), { playState: 'beaten' });
  const all = await games.list();
  expect(all.map(({ finishedOn }) => finishedOn)).toEqual([null, null, null]);
  expect(filterGames(all, 'beaten')).toHaveLength(2);
  expect([...toYears(all, await years.read()).values()].flat()).toEqual([]);

  // One game is the same as from its own menu.
  const undo = await many.change([ids[2]], { playState: 'beaten' });
  expect((await games.find(ids[2]))?.finishedOn).toBe(today(new Date(Date.UTC(2026, 0, 1, 12))));
  await undo();
  expect(await games.find(ids[2])).toMatchObject({ playState: 'onHold', finishedOn: null });
});

it('keeps what one of them was changed to in between as a change of its own', async () => {
  const { journal, ids } = await withGames('A', 'B');
  const { games, many } = journal;
  const undo = await many.change(ids, { playState: 'playing' });
  await games.setStatus(ids[0], { playState: 'beaten' });
  await games.remove(ids[1]);
  await undo();
  expect(await games.find(ids[0])).toMatchObject({ playState: 'notStarted' });
  expect((await games.listStateChanges()).map(({ state }) => state)).toEqual([
    'playing',
    'beaten',
    'notStarted',
  ]);
});

it('adds to the end of Up next in the order given, and Undo keeps the places', async () => {
  const { journal, ids, look } = await withGames('A', 'B', 'C', 'D');
  const { games, many } = journal;
  await games.saveQueue([ids[3], ids[1]]);
  const before = await look();
  const line = async () => upNext(await games.list()).map(({ title }) => title);

  const undo = await many.change([ids[2], ids[1], ids[0]], { queued: true });
  expect(await line()).toEqual(['D', 'B', 'C', 'A']);
  await undo();
  expect(await look()).toEqual(before);

  const back = await many.change([ids[0], ids[3]], { queued: false });
  expect(await line()).toEqual(['B']);
  await back();
  expect(await look()).toEqual(before);
});

it('takes back only what it changed: favorites, archive and delete', async () => {
  const { journal, ids, look } = await withGames('A', 'B', 'C');
  const { games, many, playTime } = journal;
  await games.setStatus(ids[0], { favorite: true, archived: true });
  await playTime.start(ids[1]);
  const before = await look();
  for (const change of [
    { favorite: true },
    { favorite: false },
    { archived: true },
    { archived: false },
    { deleted: true },
  ] as const) {
    const undo = await many.change(ids.slice(0, 2), change);
    if ('deleted' in change) expect(await games.list()).toHaveLength(1);
    else expect(await look()).not.toEqual(before);
    await undo();
    expect(await look()).toEqual(before);
  }
  // Deleting stops the clock, as it does for one game.
  expect(await playTime.running()).toBeNull();
});

it('puts many games in some collections and takes them out of others', async () => {
  const { journal, ids, look } = await withGames('A', 'B', 'C');
  const { collections, many } = journal;
  const cozy = await collections.save(null, { name: 'Cozy', gameIds: [ids[0], ids[2]] });
  const short = await collections.save(null, { name: 'Short', gameIds: [ids[0]] });
  const before = await look();
  const undo = await many.collect(
    [ids[0], ids[1]],
    new Map([
      [cozy, true],
      [short, false],
    ]),
  );
  const inside = async () =>
    Object.fromEntries((await collections.list()).map(({ name, gameIds }) => [name, [...gameIds].sort()]));
  expect(await inside()).toEqual({ Cozy: [...ids].sort(), Short: [] });
  await undo();
  expect(await look()).toEqual(before);
});

it('saves all of it or nothing', async () => {
  const { driver, journal, ids, look } = await withGames('A', 'B', 'C');
  const before = await look();
  const run = driver.run.bind(driver);
  let writes = 0;
  driver.run = async (sql, params) => {
    if (sql.includes('play_state') && ++writes === 2) throw new Error('disk full');
    return run(sql, params);
  };
  await expect(journal.many.change(ids, { playState: 'playing' })).rejects.toThrow('disk full');
  expect(await look()).toEqual(before);
  expect(await journal.games.listStateChanges()).toEqual([]);
});
