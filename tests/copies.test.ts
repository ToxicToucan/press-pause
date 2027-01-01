import { readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { copiesKept, createCopyKeeper } from '@/storage/copies';
import { Database } from '@/storage/database';
import { openJournal } from '@/storage/journal';
import { migrate, migrations } from '@/storage/migrations';

import { digest, fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
let day = 1;
const keeper = () => {
  const folder = dirname(path());
  return createCopyKeeper(
    {
      journal: path(),
      path: (name) => join(folder, name),
      open: async (name) => {
        const driver = openNodeDriver(join(folder, name));
        const exec = async (sql: string) => {
          await during?.(sql);
          await driver.exec(sql);
        };
        return { ...driver, exec };
      },
      remove: (name) =>
        ['', '-wal', '-shm', '-journal'].forEach((end) => rmSync(join(folder, name + end), { force: true })),
    },
    { now: () => new Date(2026, 0, day, 12), digest },
  );
};
/** Runs on every statement of a copy. */
let during: ((sql: string) => Promise<unknown>) | undefined;
const files = () => readdirSync(dirname(path())).filter((name) => /^copy-\d+\.db$/.test(name));
beforeEach(() => {
  day = 1;
  during = undefined;
});

it('makes one copy a day, only when something changed, and keeps the newest five', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const copies = keeper();
  // Nothing to lose yet.
  expect(await copies.makeIfDue()).toBe(false);
  await journal.games.add({ title: 'Tidewatch' });
  expect(await copies.makeIfDue()).toBe(true);
  await journal.games.add({ title: 'Glass Orchard' });
  expect(await copies.makeIfDue()).toBe(false);
  day = 2;
  expect(await copies.makeIfDue()).toBe(true);
  day = 3;
  expect(await copies.makeIfDue()).toBe(false);
  for (day = 4; day < 9; day++) {
    await journal.games.add({ title: `Game ${day}` });
    expect(await copies.makeIfDue()).toBe(true);
  }
  const list = await copies.list();
  expect(list.map(({ games }) => games)).toEqual([7, 6, 5, 4, 3]);
  expect(list).toHaveLength(copiesKept);
  expect(files()).toHaveLength(copiesKept);
  await copies.clear();
  expect(await copies.list()).toEqual([]);
  expect(files()).toEqual([]);
  await journal.close();
});

it('also notices what has no time of its own: a collection, another order, a removed link', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const copies = keeper();
  const first = await journal.games.add({ title: 'Tidewatch' });
  const second = await journal.games.add({ title: 'Glass Orchard' });
  const cozy = await journal.collections.save(null, { name: 'Cozy', gameIds: [] });
  await journal.games.saveQueue([first.id, second.id]);
  await copies.makeIfDue();
  const changes = [
    () => journal.collections.toggle(cozy, first.id, true),
    // One out and one in, so as many rows as before.
    async () => {
      await journal.collections.toggle(cozy, first.id, false);
      await journal.collections.toggle(cozy, second.id, true);
    },
    () => journal.games.saveQueue([second.id, first.id]),
  ];
  for (const change of changes) {
    day++;
    expect(await copies.makeIfDue()).toBe(false);
    await change();
    expect(await copies.makeIfDue()).toBe(true);
  }
});

it('brings back everything in a copy, photos too, and stores each photo once', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const { id } = await journal.games.add({ title: 'Tidewatch' });
  const data = 'QUJD'.repeat(400_000);
  await journal.games.setPhoto(id, 'cover', { data, width: 4, height: 3 });
  await journal.entries.add({ gameId: id, kind: 'note', text: 'The bell rings twice' });
  const copies = keeper();
  const before = JSON.parse(await journal.backup.create());
  await copies.make('asked');
  await copies.make('asked');
  await copies.make('asked');
  for (const name of files())
    expect(statSync(join(dirname(path()), name)).size).toBeLessThan(data.length / 2);
  expect(statSync(join(dirname(path()), 'index.db')).size).toBeLessThan(data.length * 1.5);

  const added = await journal.games.add({ title: 'Glass Orchard' });
  const [copy] = await copies.list();
  const text = String(await copies.read(copy));
  expect(JSON.parse(text).tables).toEqual(before.tables);
  expect(JSON.parse(text).createdAt).toBe(copy.madeAt);
  expect((await journal.backup.preview(text)).gamesThatGo).toEqual(['Glass Orchard']);
  await journal.backup.restore(text);
  expect(await journal.games.find(added.id)).toBeNull();
  expect(JSON.parse(await journal.backup.create()).tables.pictures[0].data).toBe(data);
  // Without copies the photos in them go as well.
  await copies.clear();
  expect(statSync(join(dirname(path()), 'index.db')).size).toBeLessThan(data.length);
  await journal.close();
});

it('makes a copy before an update changes the journal, and that one can be restored', async () => {
  const old = new Database(openNodeDriver(path()));
  await migrate(old, migrations.slice(0, 3));
  await old.transaction((sql) =>
    sql.exec(
      `INSERT INTO games (id, title, created_at, updated_at) VALUES ('g', 'Tidewatch', '2026-01-01', '2026-01-01');`,
    ),
  );
  await old.close();
  const copies = keeper();
  const journal = await openJournal(openNodeDriver(path()), fakeTools(), () => copies.make('update'));
  const [copy] = await copies.list();
  expect(copy).toMatchObject({ reason: 'update', games: 1 });
  expect((await journal.backup.preview(await copies.read(copy))).goes).toBeNull();
  await journal.close();

  // Opening it again changes nothing, so there is no second one. A copy that fails holds nothing up.
  await (await openJournal(openNodeDriver(path()), fakeTools(), () => copies.make('update'))).close();
  expect(await copies.list()).toHaveLength(1);
});

it('opens the journal when the copy before an update fails', async () => {
  const old = new Database(openNodeDriver(path()));
  await migrate(old, migrations.slice(0, 3));
  await old.close();
  const journal = await openJournal(openNodeDriver(path()), fakeTools(), () =>
    Promise.reject(new Error('disk full')),
  );
  expect(await journal.games.list()).toEqual([]);
  await journal.close();
});

it('never makes a save wait, and holds the journal as it was when it began', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  await journal.games.add({ title: 'Tidewatch' });
  let saves = 0;
  during = async (sql) => {
    if (sql !== 'COMMIT') return;
    during = undefined;
    await journal.games.add({ title: 'Glass Orchard' });
    saves++;
  };
  const copies = keeper();
  await copies.make('asked');
  expect(saves).toBe(1);
  const [copy] = await copies.list();
  expect(copy.games).toBe(1);
  expect(JSON.parse(String(await copies.read(copy))).counts.games).toBe(1);
  await journal.close();
});

it('leaves nothing behind when a copy fails, and the next one works', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  await journal.games.add({ title: 'Tidewatch' });
  const copies = keeper();
  during = (sql) => (sql === 'COMMIT' ? Promise.reject(new Error('disk full')) : Promise.resolve());
  await expect(copies.make('asked')).rejects.toThrow('disk full');
  during = undefined;
  expect(await copies.list()).toEqual([]);
  expect(files()).toEqual([]);
  expect(await copies.make('asked')).toBe(true);
  expect(await copies.list()).toHaveLength(1);
  await journal.close();
});

it('keeps the older copies when the same journal is copied again and again', async () => {
  const journal = await openJournal(openNodeDriver(path()), fakeTools());
  const copies = keeper();
  for (day = 1; day < 4; day++) {
    await journal.games.add({ title: `Game ${day}` });
    await copies.makeIfDue();
  }
  for (let tap = 0; tap < copiesKept + 1; tap++) expect(await copies.make('asked')).toBe(true);
  const list = await copies.list();
  expect(list.map(({ games }) => games)).toEqual([3, 2, 1]);
  expect(list[0].reason).toBe('asked');
  expect(files()).toHaveLength(3);
  expect(JSON.parse(String(await copies.read(list[0]))).tables.games).toHaveLength(3);
  await journal.close();
});
