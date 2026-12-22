import { parseBackup, summarize } from '@/storage/backup';
import { openJournal } from '@/storage/journal';
import { addSampleGame } from '@/storage/sample';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const otherPath = useTemporaryJournalPath();

async function filled() {
  const journal = await openJournal(openNodeDriver(path()), fakeTools('a'));
  const game = await journal.games.add({ title: 'ゼルダ’s “Lantern”', platform: 'SNES', genre: 'rpg' });
  const gone = await journal.games.add({ title: 'Tidewatch' });
  await journal.games.setStatus(game.id, { playState: 'playing', favorite: true });
  const door = await journal.entries.add({
    gameId: game.id,
    kind: 'discovery',
    text: 'Door',
    place: 'Falls',
  });
  const key = await journal.entries.add({ gameId: game.id, kind: 'todo', text: 'Key', sourceId: door.id });
  await journal.entries.add({
    gameId: game.id,
    kind: 'todo',
    text: 'Coins',
    counter: { count: 1, target: null, step: 1, unit: null, autoFinish: true },
    reminders: [{ id: null, at: 5, text: 'Visit the shop' }],
  });
  await journal.entries.add({
    gameId: game.id,
    kind: 'todo',
    text: 'Pack',
    steps: [{ id: null, text: 'Rope', optional: false }],
  });
  await journal.entries.setDone(key.id, true);
  await journal.sessions.add({
    id: 's',
    gameId: game.id,
    place: 'Falls',
    doing: null,
    nextStep: 'Go in\nthen left',
    accomplished: null,
    notes: null,
    playedAt: '2026-01-01T20:00:00.000Z',
    minutes: 30,
  });
  await addSampleGame(journal);
  await journal.games.setStatus(game.id, { overall: 47.3, stars: 4.5, review: 'Odd' });
  await journal.settings.set('theme', 'beige');
  await journal.games.remove(gone.id);
  return { journal, gameId: game.id };
}

const everything = async (journal: Awaited<ReturnType<typeof openJournal>>, gameId: string) => ({
  games: await journal.games.list(),
  deleted: await journal.games.listDeleted(),
  entries: await journal.entries.list(gameId),
  sample: await Promise.all(
    [journal.entries, journal.places, journal.people, journal.sessions].map(async (table) =>
      table.list((await journal.settings.get('sampleGame')) ?? ''),
    ),
  ),
  sessions: await journal.sessions.list(gameId),
  theme: await journal.settings.get('theme'),
});

it('restores everything into an empty journal', async () => {
  const { journal, gameId } = await filled();
  const text = await journal.backup.create();
  const empty = await openJournal(openNodeDriver(otherPath()), fakeTools('b'));
  await empty.backup.restore(text);
  expect(await everything(empty, gameId)).toEqual(await everything(journal, gameId));
  // Again over a journal that already has checklists and reminders in it.
  await empty.backup.restore(text);
  expect(await everything(empty, gameId)).toEqual(await everything(journal, gameId));
  expect(summarize(parseBackup(text))).toMatchObject({ games: 2, entries: 14, sessions: 2 });
  await journal.close();
  await empty.close();
});

it('replaces what was there, and hands it back so that can be undone', async () => {
  const { journal, gameId } = await filled();
  const text = await journal.backup.create();
  await journal.games.add({ title: 'Added later' });
  const later = await everything(journal, gameId);
  const before = await journal.backup.restore(text);
  expect((await journal.games.list()).map(({ title }) => title)).toEqual([
    'Lantern Hollow (sample)',
    'ゼルダ’s “Lantern”',
  ]);
  await journal.backup.restore(before);
  expect(await everything(journal, gameId)).toEqual(later);
  await journal.close();
});

it('leaves the journal alone when a file is damaged, foreign or newer', async () => {
  const { journal, gameId } = await filled();
  const text = await journal.backup.create();
  const now = await everything(journal, gameId);
  const change = (edit: (file: ReturnType<typeof parseBackup>) => void) => {
    const file = parseBackup(text);
    edit(file);
    return JSON.stringify(file);
  };
  const bad = [
    '',
    text.slice(0, -40),
    '{"format":"something else"}',
    change((file) => file.tables.entries.pop()),
    change((file) => (file.tables.entries[0].game_id = 'nobody')),
    change((file) => (file.tables.entries[0].text = null)),
    change((file) => (file.tables.games[0]['id) VALUES (1); --'] = 'x')),
  ];
  for (const file of bad) await expect(journal.backup.restore(file)).rejects.toThrow('damaged');
  await expect(journal.backup.restore(change((file) => (file.schema = 999)))).rejects.toThrow(
    'newer version',
  );
  expect(await everything(journal, gameId)).toEqual(now);
  await journal.close();
});
