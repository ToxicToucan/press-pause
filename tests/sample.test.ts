import { openJournal } from '@/storage/journal';
import { addSampleBasics, addSampleGame, renewSampleGame, sampleVersion } from '@/storage/sample';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = () => openJournal(openNodeDriver(path()), fakeTools());

/** Kept with a game, but not worth an example in the sample game. Say why when adding one. */
const leftOut: Record<string, string> = {
  links: 'a made-up address would open nothing',
  photos: 'the map is the one picture, to keep backups small',
  plays: 'its sessions have their minutes written in',
  sittings: 'a session that is on would start its clock',
  sitting_goals: 'they need a session that is on',
  thoughts: 'the inbox belongs to no game',
  collections: 'they are the player’s own shelves',
  collection_games: 'they are the player’s own shelves',
  placements: 'they are how the player’s own shelves look',
  drafts: 'only half-written forms',
  finishes: 'finishing a made-up game doesn’t count',
  kept_files: 'they are about a folder outside the app',
  kept_versions: 'they need two devices',
  sync_rows: 'they are only about this device',
  sync_state: 'they are only about this device',
  badges: 'they are the player’s own',
};

it('has an example of everything a game can keep', async () => {
  const driver = openNodeDriver(path());
  const journal = await openJournal(driver, fakeTools());
  await addSampleGame(journal);
  const tables = await driver.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    [],
  );
  const empty: string[] = [];
  for (const { name } of tables) {
    if ((await driver.all(`SELECT 1 FROM ${name} LIMIT 1`, [])).length === 0) empty.push(name);
  }
  // A new table here means a new feature: add an example in src/storage/sample.ts and raise sampleVersion.
  expect(empty.sort()).toEqual(Object.keys(leftOut).sort());
  await journal.close();
});

it('opens on the first playthrough, with everyone on the board and pins on the map', async () => {
  const journal = await open();
  const id = await addSampleGame(journal);
  expect((await journal.playthroughs.list(id)).map(({ isCurrent }) => isCurrent)).toEqual([true, false]);
  const people = await journal.people.list(id);
  expect((await journal.connections.board(id)).cards).toHaveLength(people.length);
  expect((await journal.connections.list(id)).filter(({ certainty }) => certainty === 'theory')).toHaveLength(
    1,
  );
  const [map] = await journal.maps.list(id);
  expect(map.pins).toHaveLength(2);
  // The spoiler is there without what it says.
  expect(JSON.stringify(await journal.entries.list(id))).not.toContain('herself');
  await journal.close();
});

it('puts the new one next to an old one and keeps what the player wrote there', async () => {
  const journal = await open();
  const old = await addSampleBasics(journal);
  await journal.entries.add({ gameId: old, kind: 'note', text: 'Mine' });
  await journal.settings.set('yearLeavesOut', 'another');
  const before = await journal.entries.list(old);

  const id = await renewSampleGame(journal, (await journal.games.find(old))!);
  expect(await journal.entries.list(old)).toEqual(before);
  expect((await journal.games.find(old))?.title).toBe('Lantern Hollow (old sample)');
  expect((await journal.games.find(old))?.genre).toBe('mystery');
  expect((await journal.games.find(id))?.title).toBe('Lantern Hollow (sample)');
  expect(await journal.settings.get('sampleGame')).toBe(id);
  expect(await journal.settings.get('sampleVersion')).toBe(String(sampleVersion));
  expect(await journal.settings.get('yearLeavesOut')).toBe(`another,${old}`);
  await journal.close();
});

it('tells the pages once when all of it is there, also when it breaks off', async () => {
  const journal = await open();
  let told = 0;
  journal.onChange(() => told++);
  await addSampleGame(journal);
  expect(told).toBe(1);
  await expect(
    journal.together(async () => {
      await journal.games.add({ title: 'Tin Harbor' });
      throw new Error('Something broke');
    }),
  ).rejects.toThrow('Something broke');
  expect(told).toBe(2);
  // Afterward every save is heard of again, and nothing saved says nothing.
  await journal.games.add({ title: 'Tidewatch' });
  await journal.together(async () => undefined);
  expect(told).toBe(3);
  await journal.close();
});
