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
  deleted: await journal.trash.list(),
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
  expect(summarize(parseBackup(text))).toMatchObject({ games: 2, entries: 20, sessions: 3 });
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
    // As an older version wrote it, so that this reaches the checks behind the hashes.
    delete file.hashes;
    file.formatVersion = 1;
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

it('notices a single changed letter or dot, and leaves the journal alone', async () => {
  const { journal, gameId } = await filled();
  await journal.games.setPhoto(gameId, 'cover', { data: 'QUJDREVG', width: 4, height: 3 });
  const text = await journal.backup.create();
  const now = await everything(journal, gameId);
  for (const [from, to] of [
    ['QUJDREVG', 'QUJDREVH'],
    ['"Door"', '"Doom"'],
    [/"entries":"[0-9a-f]/, '"entries":"x'],
  ] as const) {
    const damaged = text.replace(from, to);
    expect(damaged).not.toBe(text);
    await expect(journal.backup.preview(damaged)).rejects.toThrow('damaged');
    await expect(journal.backup.restore(damaged)).rejects.toThrow('damaged');
  }
  const file = JSON.parse(text);
  delete file.hashes.photos;
  delete file.hashes.links;
  file.hashes.games = undefined;
  await expect(journal.backup.restore(JSON.stringify(file))).rejects.toThrow('damaged');
  expect(await everything(journal, gameId)).toEqual(now);
  await journal.close();
});

it('says what a restore would change before it does', async () => {
  const { journal, gameId } = await filled();
  const text = await journal.backup.create();
  expect(await journal.backup.preview(text)).toMatchObject({ goes: null, comesBack: null, getsOlder: null });
  await journal.games.add({ title: 'Added later' });
  const [first] = await journal.entries.list(gameId);
  await journal.entries.remove(first.id);
  await journal.games.edit(gameId, { title: 'Renamed' });
  expect(await journal.backup.preview(text)).toMatchObject({
    goes: '1 game',
    gamesThatGo: ['Added later'],
    comesBack: '1 note or to-do',
    getsOlder: '1 game',
  });
  await journal.close();
});

it('never calls a backup the same when it would take something away', async () => {
  const { journal, gameId } = await filled();
  const text = await journal.backup.create();
  expect((await journal.backup.preview(text)).isSame).toBe(true);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await journal.games.setNotes(gameId, 'Three pages about the lantern');
  await journal.inbox.add('Which game was the one with the bell?');
  const notes = await journal.backup.preview(text);
  expect(notes).toMatchObject({
    isSame: false,
    goes: '1 thought in the Inbox',
    getsOlder: '1 game’s Notes page, stars or progress',
  });
  await journal.backup.restore(text);
  expect((await journal.backup.preview(text)).isSame).toBe(true);
  // Too small to name, and still not the same.
  await journal.games.setQueued(gameId, true);
  expect(await journal.backup.preview(text)).toMatchObject({ isSame: false, goes: null, getsOlder: null });
  await journal.close();
});

it('leaves the copy from an earlier restore alone when this one fails', async () => {
  const { journal } = await filled();
  const file = JSON.parse(await journal.backup.create());
  file.formatVersion = 1;
  file.tables.entries[0].playthrough_id = 'nowhere';
  const keep = jest.fn(async () => undefined);
  await expect(journal.backup.restore(JSON.stringify(file), keep)).rejects.toThrow('damaged');
  expect(keep).not.toHaveBeenCalled();
  await journal.close();
});

it('replaces nothing when the copy of the old journal can’t be kept', async () => {
  const { journal, gameId } = await filled();
  const text = await journal.backup.create();
  await journal.games.add({ title: 'Added later' });
  const now = await everything(journal, gameId);
  const full = async () => Promise.reject(new Error('disk full'));
  await expect(journal.backup.restore(text, full)).rejects.toThrow('disk full');
  expect(await everything(journal, gameId)).toEqual(now);
  let kept = '';
  await journal.backup.restore(text, async (before) => void (kept = before));
  await journal.backup.restore(kept);
  expect(await everything(journal, gameId)).toEqual(now);
  await journal.close();
});
