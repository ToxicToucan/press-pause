import { NewerJournalError, ValidationError } from '@/domain/basics/errors';
import { Database, type SqlDriver } from '@/storage/database';
import { openJournal } from '@/storage/journal';
import { latestSchemaVersion, migrate, migrations } from '@/storage/migrations';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string, driver = openNodeDriver(path())) => openJournal(driver, fakeTools(prefix));

const titles = (games: { title: string }[]) => games.map((game) => game.title);

/** A second connection that looks at the file directly. */
async function inspect<Row>(sql: string): Promise<Row[]> {
  const driver = openNodeDriver(path());
  try {
    return await driver.all<Row>(sql, []);
  } finally {
    await driver.close();
  }
}

const count = async (table: string) =>
  (await inspect<{ n: number }>(`SELECT count(*) AS n FROM ${table}`))[0].n;

describe('saving games', () => {
  it('keeps two games, unchanged, after a restart', async () => {
    const first = await open('a');
    await first.games.add({ title: 'Lantern Hollow' });
    await first.games.add({ title: '  霧の灯台 – Émile’s Quest 🏮 ' });
    const before = await first.games.list();
    await first.close();

    const second = await open('b');
    expect(await second.games.list()).toEqual(before);
    expect(titles(before)).toEqual(['霧の灯台 – Émile’s Quest 🏮', 'Lantern Hollow']);
    await second.close();
  });

  it('keeps two games with the same title apart', async () => {
    const journal = await open();
    const one = await journal.games.add({ title: 'Lantern Hollow' });
    const two = await journal.games.add({ title: 'Lantern Hollow' });
    expect(one.id).not.toBe(two.id);
    expect(await journal.games.list()).toHaveLength(2);
    await journal.close();
  });

  it('refuses an empty or oversized title and saves nothing', async () => {
    const journal = await open();
    await expect(journal.games.add({ title: ' \n ' })).rejects.toThrow(ValidationError);
    await expect(journal.games.add({ title: 'x'.repeat(201) })).rejects.toThrow(ValidationError);
    expect(await journal.games.list()).toEqual([]);
    await journal.close();
  });

  it('saves nothing when a write fails halfway, and still works afterwards', async () => {
    const real = openNodeDriver(path());
    let failing = false;
    const flaky: SqlDriver = {
      ...real,
      run: async (sql, params) => {
        if (failing && sql.includes('INTO editions')) throw new Error('disk full');
        return real.run(sql, params);
      },
    };
    const journal = await open('a', flaky);
    await journal.games.add({ title: 'Saved earlier' });
    const changed = jest.fn();
    journal.onChange(changed);

    failing = true;
    await expect(journal.games.add({ title: 'Half saved' })).rejects.toThrow('disk full');
    expect(titles(await journal.games.list())).toEqual(['Saved earlier']);
    expect(changed).not.toHaveBeenCalled();

    failing = false;
    await journal.games.add({ title: 'Second try' });
    await journal.close();

    const reopened = await open('b');
    expect(titles(await reopened.games.list())).toEqual(['Second try', 'Saved earlier']);
    await reopened.close();
  });

  it('does not let a failed save undo another save made at the same time', async () => {
    const db = new Database(openNodeDriver(path()));
    await migrate(db);
    const insert = `INSERT INTO games (id, title, created_at, updated_at) VALUES (?, ?, '', '')`;
    const failing = db.transaction(async (sql) => {
      await sql.run(insert, 'bad', 'Bad');
      await new Promise((resolve) => setTimeout(resolve, 5));
      throw new Error('stop');
    });
    const working = db.transaction((sql) => sql.run(insert, 'good', 'Good'));
    await expect(failing).rejects.toThrow('stop');
    await working;
    expect(await db.read((sql) => sql.all('SELECT id FROM games'))).toEqual([{ id: 'good' }]);
    await db.close();
  });
});

it('remembers the chosen theme after a restart', async () => {
  const first = await open();
  expect(await first.settings.get('theme')).toBeNull();
  await first.settings.set('theme', 'beige');
  await first.settings.set('theme', 'brown');
  await first.close();
  const second = await open();
  expect(await second.settings.get('theme')).toBe('brown');
  await second.close();
});

describe('playthroughs', () => {
  it('starts one only when the journal is first used, then reuses it', async () => {
    const journal = await open('a');
    const game = await journal.games.add({ title: 'Lantern Hollow' });
    expect(await count('playthroughs')).toBe(0);

    const [one, two] = await Promise.all([
      journal.games.ensurePlaythrough(game.id),
      journal.games.ensurePlaythrough(game.id),
    ]);
    expect(two).toEqual(one);
    await journal.close();

    const reopened = await open('b');
    expect(await reopened.games.ensurePlaythrough(game.id)).toEqual(one);
    expect(await count('playthroughs')).toBe(1);
    await reopened.close();
  });

  it('cannot use an edition that belongs to another game', async () => {
    const journal = await open();
    const one = await journal.games.add({ title: 'One' });
    const two = await journal.games.add({ title: 'Two' });
    const { editionId } = await journal.games.ensurePlaythrough(two.id);
    await journal.close();

    const driver = openNodeDriver(path());
    await driver.exec('PRAGMA foreign_keys = ON');
    await expect(
      driver.run(
        `INSERT INTO playthroughs (id, game_id, edition_id, started_at, created_at, updated_at)
         VALUES ('x', ?, ?, '', '', '')`,
        [one.id, editionId],
      ),
    ).rejects.toThrow(/FOREIGN KEY/);
    await driver.close();
  });

  it('refuses a game that does not exist', async () => {
    const journal = await open();
    await expect(journal.games.ensurePlaythrough('missing')).rejects.toThrow('This game was deleted');
    await journal.close();
  });
});

describe('upgrading an older journal', () => {
  async function seedVersionOne() {
    const driver = openNodeDriver(path());
    await driver.exec(`
      ${migrations[0]}
      INSERT INTO games (id, title, created_at, updated_at) VALUES
        ('old-1', 'Lantern Hollow', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'),
        ('old-2', 'Tidewatch', '2025-02-01T00:00:00.000Z', '2025-02-01T00:00:00.000Z');
      PRAGMA user_version = 1;
    `);
    await driver.close();
  }

  it('keeps the games, gives each one an edition, and is safe to run twice', async () => {
    await seedVersionOne();
    const first = await open('a');
    expect(titles(await first.games.list())).toEqual(['Tidewatch', 'Lantern Hollow']);
    await first.close();
    const editions = await inspect('SELECT id, game_id FROM editions ORDER BY game_id');
    expect(editions).toHaveLength(2);

    const second = await open('b');
    await second.close();
    expect(await inspect('SELECT id, game_id FROM editions ORDER BY game_id')).toEqual(editions);
    expect(await inspect('PRAGMA user_version')).toEqual([{ user_version: latestSchemaVersion }]);
  });

  it('leaves the old journal untouched if an upgrade fails, then recovers', async () => {
    await seedVersionOne();
    const db = new Database(openNodeDriver(path()));
    const broken = [migrations[0], `${migrations[1]}; INSERT INTO nowhere VALUES (1);`];
    await expect(migrate(db, broken)).rejects.toThrow(/nowhere/);
    await db.close();
    expect(await inspect('PRAGMA user_version')).toEqual([{ user_version: 1 }]);
    expect(await inspect(`SELECT name FROM sqlite_master WHERE name = 'editions'`)).toEqual([]);

    const journal = await open();
    expect(await journal.games.list()).toHaveLength(2);
    await journal.close();
  });

  it('refuses a journal from a newer app without changing it', async () => {
    const driver = openNodeDriver(path());
    await driver.exec('PRAGMA user_version = 99');
    await driver.close();
    await expect(open()).rejects.toThrow(NewerJournalError);
    expect(await inspect('PRAGMA user_version')).toEqual([{ user_version: 99 }]);
    expect(await inspect('SELECT name FROM sqlite_master')).toEqual([]);
  });
});
