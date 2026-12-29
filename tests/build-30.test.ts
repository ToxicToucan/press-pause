/** A made-up journal that build 30's own code wrote, taken to this version both ways a phone can. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { blankAchievement } from '@/domain/journal/achievement';
import { blankEntry } from '@/domain/journal/entry';
import { blankPerson } from '@/domain/world/person';
import { search } from '@/domain/journal/search';
import type { SqlValue } from '@/storage/database';
import { openJournal, type Journal } from '@/storage/journal';
import { migrations } from '@/storage/migrations';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();
const open = (where = path()) => openJournal(openNodeDriver(where), fakeTools('new'));
const backup = readFileSync(join(__dirname, 'fixtures', 'build-30.json'), 'utf8');
const { tables } = JSON.parse(backup) as { tables: Record<string, Record<string, SqlValue>[]> };
const [game, other] = ['Tidewatch', 'Red Relay'].map(
  (title) => tables.games.find((row) => row.title === title)!.id as string,
);
const replay = { kind: 'replay', name: null, keepLinks: false } as const;
const photo = { data: 'QUJD', width: 4, height: 3 };

/** The journal file as it is on a phone with build 30. */
async function install() {
  const driver = openNodeDriver(path());
  await driver.exec(migrations.slice(0, 12).join('\n'));
  await driver.exec('PRAGMA foreign_keys = OFF');
  for (const [table, rows] of Object.entries(tables)) {
    for (const row of rows) {
      const names = Object.keys(row);
      await driver.run(
        `INSERT INTO ${table} (${names.join()}) VALUES (${names.map(() => '?').join()})`,
        Object.values(row),
      );
    }
  }
  await driver.exec('PRAGMA user_version = 12');
  await driver.close();
}

/** Everything a page of one game is drawn from. */
const pages = async (journal: Journal, id: string) => {
  const { updatedAt, stateChangedAt, ...about } = (await journal.games.find(id))!;
  return {
    about,
    copies: await journal.games.listCopies(id),
    tabs: await journal.ownTabs.list(id),
    entries: await journal.entries.list(id),
    people: await journal.people.list(id),
    places: await journal.places.list(id),
    maps: await journal.maps.list(id),
    achievements: await journal.achievements.list(id),
    sessions: await journal.sessions.list(id),
    photos: await journal.photos.list(id),
    links: await journal.links.list(id),
    time: await journal.playTime.find(id),
  };
};

const all = async (journal: Journal) => ({
  game: await pages(journal, game),
  other: await pages(journal, other),
  trash: await journal.trash.list(),
  inbox: await journal.inbox.list(),
  collections: await journal.collections.list(),
  stored: await journal.photos.stored(),
  theme: await journal.settings.get('theme'),
});

it('changes no value that build 30 saved', async () => {
  await install();
  await (await open()).close();
  const driver = openNodeDriver(path());
  for (const [table, before] of Object.entries(tables)) {
    const after = await driver.all<Record<string, SqlValue>>(`SELECT * FROM ${table} ORDER BY rowid`, []);
    expect(after).toHaveLength(before.length);
    after.forEach((row, index) => {
      // Half stars became a percentage in tenths.
      const { stars, ...kept } = before[index];
      expect(row).toMatchObject(kept);
      if (stars !== undefined) expect(row.score).toBe(stars && Number(stars) * 100);
    });
  }
  await driver.close();
});

it('gives the same journal from an update as from restoring a backup', async () => {
  await install();
  const updated = await open();
  const restored = await open(otherPath());
  // What is there first has two playthroughs of its own, and all of it goes.
  const { id } = await restored.games.add({ title: 'Something else' });
  await restored.playthroughs.start(id, replay);
  await restored.backup.restore(backup);
  const now = await all(updated);
  expect(await all(restored)).toEqual(now);

  expect(now.game.entries.map(({ text }) => text)).toEqual(
    expect.arrayContaining(['Locked door', 'Shells', 'Checklist', 'Soup', 'Moved thought', 'Open goal']),
  );
  expect(now.game.people.map(({ name }) => name).sort()).toEqual(['Night Watch', 'The masked one']);
  expect(now.game.photos).toHaveLength(2);
  expect(now.game.links).toHaveLength(2);
  expect(now.other.photos).toHaveLength(1);
  expect(now.trash.map(({ title }) => title).sort()).toEqual([
    'Deleted game',
    'Old',
    'Old link',
    'Old note',
    'Old person',
    'Old place',
    'Old stop',
    'Old tab',
    'Photo',
  ]);
  expect(now.game.time.sitting).not.toBeNull();
  await updated.close();
  await restored.close();
});

it('starts a replay of a build 30 game, with everything new going to the right playthrough', async () => {
  await install();
  const journal = await open();
  await expect(journal.playthroughs.start(game, replay)).rejects.toThrow('A session is still open');
  await journal.playTime.end(game);
  const first = await pages(journal, game);
  const { id, before } = await journal.playthroughs.start(game, replay);

  const blind = await pages(journal, game);
  for (const part of ['entries', 'people', 'places', 'maps', 'achievements', 'sessions', 'photos', 'links']) {
    expect(blind[part as 'entries']).toEqual([]);
  }
  expect(search(await journal.search.records(), 'shells')).toEqual([]);
  expect(JSON.stringify([await journal.trash.list(), await journal.photos.stored()])).not.toMatch(
    /Old (note|person|place|stop|link)|At the well|masked/,
  );
  expect(await journal.drafts.get(`stop/${game}`)).toBeNull();

  // What a voice memo, the inbox, maps and achievements add.
  const memo = await journal.entries.add({ ...blankEntry, gameId: game, kind: 'note', text: 'Fresh memo' });
  await journal.inbox.move(await journal.inbox.add('Fresh thought'), game, {
    kind: 'todo',
    discoveryType: null,
    tabId: null,
  });
  const person = await journal.people.add(game, { ...blankPerson, name: 'Fresh face' });
  await journal.photos.add(game, { personId: person, placeId: null, entryId: null }, photo);
  const map = await journal.maps.add(game, 'Fresh map', photo);
  await journal.maps.addPin(map, { x: 0.5, y: 0.5 }, { kind: 'entry', id: memo.id });
  const goal = await journal.achievements.add(game, { ...blankAchievement, title: 'Fresh medal' });
  // Something from the first playthrough can't be tied to this one.
  const { id: shells } = first.entries.find(({ text }) => text === 'Shells')!;
  await expect(journal.maps.addPin(map, { x: 0.1, y: 0.1 }, { kind: 'entry', id: shells })).rejects.toThrow(
    'no longer here',
  );
  await expect(
    journal.achievements.edit(goal, { ...blankAchievement, title: 'Fresh medal', entryId: shells }),
  ).rejects.toThrow('no longer here');
  const second = await pages(journal, game);

  await journal.playthroughs.switchTo(before);
  expect(await pages(journal, game)).toEqual(first);
  await expect(journal.maps.addPin(map, { x: 0.1, y: 0.1 }, { kind: 'entry', id: shells })).rejects.toThrow(
    'no longer here',
  );
  await journal.playthroughs.switchTo(id);
  expect(await pages(journal, game)).toEqual(second);
  expect(second.entries.map(({ text }) => text).sort()).toEqual(['Fresh memo', 'Fresh thought']);

  // Bringing back everything and then deleting it all for good leaves no loose ends.
  await journal.playthroughs.switchTo(before);
  for (const { kind, id: deleted } of await journal.trash.list()) await journal.trash.restore(kind, deleted);
  expect(await journal.trash.list()).toEqual([]);
  await journal.playthroughs.remove(before);
  await journal.trash.erase('run', before);
  expect(await pages(journal, game)).toMatchObject({ entries: second.entries, maps: second.maps });
  await journal.close();
});
