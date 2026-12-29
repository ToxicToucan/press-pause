/** What docs/FOUNDATION.md promises: another app can be made from the same code and journal. */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { playStates } from '@/domain/games/game';
import { kinds, stateOf, toKind } from '@/domain/games/kinds';
import { byPlacement, onShelf } from '@/domain/shelves/shelf';
import { openJournal } from '@/storage/journal';
import { migrations } from '@/storage/migrations';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const at = "'2026-12-01T00:00:00.000Z'";

async function start() {
  const driver = openNodeDriver(path());
  const journal = await openJournal(driver, fakeTools());
  const ids: string[] = [];
  for (const title of ['Tidewatch', 'Glass Orchard', 'Hollow']) {
    ids.push((await journal.games.add({ title })).id);
  }
  return { driver, journal, ids };
}

/** These know what a game is. Everything else in src/domain has to work for a book as well. */
const aboutGames = [
  'document',
  'friend-picture',
  'game',
  'glance',
  'kinds',
  'layouts',
  'library',
  'lookup',
  'memo',
  'notepad',
  'numbers',
  'pick',
  'playthrough',
  'script',
  'spreadsheet',
  'tabs',
  'timeline',
  'todos',
  'year',
  'year-picture',
];

it('keeps what is about games out of the shared rules', () => {
  // The folders in src/domain are only for finding things. A file keeps one name wherever it is.
  const folder = join(__dirname, '../src/domain');
  const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((name) =>
    name.endsWith('.ts'),
  );
  const names = new Set(files.map((name) => basename(name, '.ts')));
  const uses = new Map(
    files.map((name) => {
      const text = readFileSync(join(folder, name), 'utf8');
      const found = [...text.matchAll(/from '(?:\.|@\/domain)\/(?:[\w-]+\/)?([\w-]+)'/g)].map(
        ([, other]) => other,
      );
      return [basename(name, '.ts'), found.filter((other) => names.has(other))];
    }),
  );
  expect(names.size).toBe(files.length);
  const reaches = (name: string, seen = new Set<string>()): boolean =>
    name === 'game' ||
    (!seen.has(name) && (seen.add(name), (uses.get(name) ?? []).some((other) => reaches(other, seen))));
  expect([...uses.keys()].filter((name) => reaches(name)).sort()).toEqual(aboutGames);
});

it('has a word for every state of every kind', () => {
  for (const { states } of Object.values(kinds)) {
    expect(Object.keys(states)).toEqual(Object.keys(playStates));
  }
  expect(stateOf({ kind: 'game', playState: 'onHold' })).toBe('On hold');
  expect(toKind('toString')).toBe('game');
});

it('keeps a kind it does not know, also through a backup', async () => {
  const { driver, journal, ids } = await start();
  await driver.run("UPDATE games SET kind = 'book' WHERE id = ?", [ids[0]]);
  await journal.games.setStatus(ids[0], { playState: 'playing' });
  expect(await journal.games.find(ids[0])).toMatchObject({ kind: 'game', playState: 'playing' });
  await journal.backup.restore(await journal.backup.create());
  expect(await driver.all('SELECT kind FROM games ORDER BY rowid', [])).toEqual([
    { kind: 'book' },
    { kind: 'game' },
    { kind: 'game' },
  ]);
  await journal.close();
});

it('lets a game stand one way here and another way there', async () => {
  const { journal, ids } = await start();
  const { collections, shelves, games } = journal;
  const [tide, glass, hollow] = ids;
  const cozy = await collections.save(null, { name: 'Cozy', emoji: '🌿', gameIds: ids });
  expect(await shelves.list()).toEqual([]);

  await shelves.turn(`in:${cozy}`, [tide, glass], 'spine');
  await shelves.turn('playing', [tide], 'lying');
  await shelves.arrange(cozy, [glass, tide]);
  const placed = async () => onShelf(await shelves.list(), `in:${cozy}`);
  // Hollow has no place yet, so it comes first.
  expect(byPlacement(await games.list(), await placed()).map(({ id }) => id)).toEqual([hollow, glass, tide]);
  expect((await placed()).get(tide)).toMatchObject({ pose: 'spine', position: 2 });
  expect(onShelf(await shelves.list(), 'playing').get(tide)).toMatchObject({ pose: 'lying', position: null });

  // Turned back to its cover it keeps its place, and out of the order it keeps its pose.
  await shelves.turn(`in:${cozy}`, [tide], 'cover');
  expect((await placed()).get(tide)).toMatchObject({ pose: 'cover', position: 2 });
  await shelves.arrange(cozy, [tide]);
  expect((await placed()).get(glass)).toMatchObject({ pose: 'spine', position: null });
  await shelves.turn(`in:${cozy}`, [glass], 'cover');
  expect((await placed()).has(glass)).toBe(false);
  await journal.close();
});

it('never puts a game on a shelf, and remembers how it stood', async () => {
  const { journal, ids } = await start();
  const { collections, shelves, trash, games } = journal;
  const cozy = await collections.save(null, { name: 'Cozy', gameIds: ids });
  const short = await collections.save(null, { name: 'Short', gameIds: ids });
  await shelves.turn(`in:${cozy}`, ids, 'spine');
  await shelves.turn(`in:${short}`, ids, 'lying');
  await collections.toggle(cozy, ids[0], false);
  expect((await collections.list())[0].gameIds).toHaveLength(2);
  await collections.toggle(cozy, ids[0], true);
  expect(onShelf(await shelves.list(), `in:${cozy}`).get(ids[0])?.pose).toBe('spine');

  await collections.remove(cozy);
  await trash.erase('collection', cozy);
  await games.remove(ids[0]);
  expect(await shelves.list()).toHaveLength(2);
  await trash.erase('game', ids[0]);
  expect((await shelves.list()).map(({ shelf, id }) => [shelf, id])).toEqual([
    [`in:${short}`, ids[1]],
    [`in:${short}`, ids[2]],
  ]);
  await journal.close();
});

it('puts collections in order, and keeps their emoji', async () => {
  const { journal } = await start();
  const { collections } = journal;
  const names = async () => (await collections.list()).map(({ name, emoji }) => `${emoji ?? ''}${name}`);
  const cozy = await collections.save(null, { name: 'Cozy', emoji: '🌿', gameIds: [] });
  const weekend = await collections.save(null, { name: 'Weekend', gameIds: [] });
  await collections.save(null, { name: 'Autumn', gameIds: [] });
  expect(await names()).toEqual(['Autumn', '🌿Cozy', 'Weekend']);
  await collections.arrange([weekend, cozy]);
  await collections.save(cozy, { name: 'Calm', gameIds: [] });
  expect(await names()).toEqual(['Weekend', '🌿Calm', 'Autumn']);
  await collections.save(cozy, { name: 'Calm', emoji: null, gameIds: [] });
  expect(await names()).toEqual(['Weekend', 'Calm', 'Autumn']);
  await journal.close();
});

it('brings a journal and its collections along from build 113', async () => {
  const old = openNodeDriver(path());
  await old.exec(`
    ${migrations.slice(0, 29).join('\n')}
    INSERT INTO games (id, title, created_at, updated_at) VALUES ('g', 'Tidewatch', ${at}, ${at});
    INSERT INTO library_entries (game_id, play_state, created_at, updated_at) VALUES ('g', 'playing', ${at}, ${at});
    INSERT INTO collections (id, name, created_at, updated_at) VALUES ('c', 'Cozy', ${at}, ${at});
    INSERT INTO collection_games (collection_id, game_id) VALUES ('c', 'g');
    INSERT INTO settings (key, value, updated_at) VALUES ('libraryOrder', 'g', ${at});
    PRAGMA user_version = 29;
  `);
  await old.close();
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  expect(await journal.games.list()).toMatchObject([{ id: 'g', kind: 'game', collectionIds: ['c'] }]);
  expect(await journal.collections.list()).toEqual([{ id: 'c', name: 'Cozy', emoji: null, gameIds: ['g'] }]);
  expect(await journal.shelves.list()).toEqual([]);
  expect(await journal.settings.get('libraryOrder')).toBe('g');
  await journal.close();
});
