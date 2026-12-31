import { describeCopy, parseDay } from '@/domain/games/game';
import { filterGames, moveBy, sortGames, upNext, usefulFilters } from '@/domain/games/library';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = () => openJournal(openNodeDriver(path()), fakeTools());

async function withGames(...titles: string[]) {
  const journal = await open();
  const ids: string[] = [];
  for (const title of titles) ids.push((await journal.games.add({ title })).id);
  return { journal, ids };
}

it('keeps a game in three collections, and in the library when one is deleted', async () => {
  const { journal, ids } = await withGames('Tidewatch', 'Glass Orchard');
  const [tide, glass] = ids;
  const { collections, games } = journal;
  const cozy = await collections.save(null, { name: 'Cozy', gameIds: [tide, glass] });
  await collections.save(null, { name: 'Weekend', gameIds: [tide] });
  await collections.save(null, { name: 'Short', gameIds: [tide] });
  expect((await games.find(tide))?.collectionIds).toHaveLength(3);

  await collections.remove(cozy);
  expect((await games.find(tide))?.collectionIds).toHaveLength(2);
  expect(await games.list()).toHaveLength(2);
  await collections.restore(cozy);
  const all = await games.list();
  expect(filterGames(all, `in:${cozy}`)).toHaveLength(2);
  expect(
    usefulFilters(all, 'all', await collections.list()).find(({ label }) => label === 'Cozy')?.count,
  ).toBe(2);

  await expect(collections.save(null, { name: ' cozy ', gameIds: [] })).rejects.toThrow('already have');
  await expect(collections.save(null, { name: ' ', gameIds: [] })).rejects.toThrow('name');
});

it('puts a batch back with undo, and a deleted game keeps its collections', async () => {
  const { journal, ids } = await withGames('Tidewatch', 'Glass Orchard', 'Red Relay');
  const { collections, games } = journal;
  const id = await collections.save(null, { name: 'Cozy', gameIds: [ids[0]] });
  const [before] = await collections.list();
  await collections.save(id, { name: 'Calm', gameIds: ids });
  await collections.save(id, before);
  expect(await collections.list()).toEqual([before]);

  await games.remove(ids[0]);
  await collections.save(id, { name: 'Cozy', gameIds: [ids[1]] });
  await games.restore(ids[0]);
  expect((await collections.list())[0].gameIds.sort()).toEqual([ids[0], ids[1]].sort());
});

it('remembers the order of Up Next after a restart', async () => {
  const { journal, ids } = await withGames('A', 'B', 'C');
  for (const id of ids) await journal.games.setQueued(id, true);
  await journal.games.saveQueue(moveBy(ids, ids[2], -1));
  await journal.close();

  const again = await open();
  const titles = async () => upNext(await again.games.list()).map(({ title }) => title);
  expect(await titles()).toEqual(['A', 'C', 'B']);
  await again.games.setQueued(ids[0], false);
  expect(await titles()).toEqual(['C', 'B']);
  expect(moveBy(ids, ids[0], -1)).toEqual(ids);
});

it('keeps the place of a deleted game in Up Next while the others are moved', async () => {
  const { journal, ids } = await withGames('A', 'B', 'C', 'D');
  const { games } = journal;
  await games.saveQueue(ids);
  await games.remove(ids[1]);
  await games.saveQueue([ids[2], ids[0], ids[3]]);
  const titles = async () => upNext(await games.list()).map(({ title }) => title);
  expect(await titles()).toEqual(['C', 'A', 'D']);
  await games.restore(ids[1]);
  expect(await titles()).toEqual(['C', 'B', 'A', 'D']);
  await games.saveQueue([ids[0]]);
  expect(await titles()).toEqual(['A']);
});

it('keeps several copies of one game apart', async () => {
  const { journal, ids } = await withGames('Tidewatch');
  const [id] = ids;
  const { games } = journal;
  await games.edit(id, { title: 'Tidewatch', platform: 'Switch', format: 'physical', store: 'Top shelf' });
  const other = await games.saveCopy(id, null, { platform: 'PC', format: 'digital', ownership: 'borrowed' });
  expect((await games.listCopies(id)).map(describeCopy)).toEqual([
    'Switch · Physical · Top shelf',
    'PC · Digital · Borrowed',
  ]);
  expect(await games.find(id)).toMatchObject({ platform: 'Switch', store: 'Top shelf' });
  await games.removeCopy(other);
  expect(await games.listCopies(id)).toHaveLength(1);
});

it('keeps hidden progress out of filters and sorting, and priority apart from the queue', async () => {
  const { journal, ids } = await withGames('Done', 'Half', 'New');
  const { games } = journal;
  await games.setStatus(ids[0], { overall: 100, hidesProgress: true, priority: 'low' });
  await games.setStatus(ids[1], {
    overall: 47.3,
    priority: 'high',
    rating: { score: 80, as: 'stars' },
    wantsReplay: true,
  });
  const all = await games.list();
  const titles = (list: typeof all) => list.map(({ title }) => title);
  expect(filterGames(all, 'complete')).toEqual([]);
  expect(titles(sortGames(all, 'percent'))).toEqual(['Half', 'Done', 'New']);
  expect(titles(sortGames(all, 'priority'))).toEqual(['Half', 'Done', 'New']);
  expect(titles(filterGames(all, 'replay'))).toEqual(['Half']);
  expect(titles(filterGames(all, 'unrated')).sort()).toEqual(['Done', 'New']);
  expect(all.every(({ queuePosition }) => queuePosition === null)).toBe(true);
});

it('reads a finish date, and only real days', () => {
  expect(parseDay('2026-12-4')).toBe('2026-12-04');
  expect(parseDay(' ')).toBeNull();
  for (const wrong of ['2026-02-30', '12/24/2026', 'soon', '0026-01-01']) {
    expect(() => parseDay(wrong)).toThrow('year-month-day');
  }
});
