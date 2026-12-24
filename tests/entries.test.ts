import { openRelatives, sortEntries } from '@/domain/entry';
import { filterGames } from '@/domain/library';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const texts = (entries: { text: string }[]) => entries.map((entry) => entry.text);

it('keeps an entry, its extras and its first wording after a restart', async () => {
  const first = await open('a');
  const game = await first.games.add({ title: 'Lantern Hollow' });
  const { id, ...added } = await first.entries.add({
    gameId: game.id,
    kind: 'discovery',
    text: ' Weird door near waterfall ',
  });
  await first.entries.edit(id, {
    ...added,
    text: 'Door behind the waterfall',
    place: 'Old mill',
    details: 'Needs a round key',
    discoveryType: 'lockedDoor',
    needsReturn: true,
    pinned: true,
  });
  await first.entries.setDone(id, true);
  await first.entries.setDone(id, false);
  const saved = await first.entries.find(id);
  await first.close();

  const second = await open('b');
  expect(await second.entries.find(id)).toEqual(saved);
  expect(saved).toMatchObject({
    text: 'Door behind the waterfall',
    originalText: 'Weird door near waterfall',
    place: 'Old mill',
    discoveryType: 'lockedDoor',
    needsReturn: true,
    pinned: true,
    doneAt: null,
  });
  await second.close();
});

it('never shows one game the entries of another', async () => {
  const journal = await open();
  const one = await journal.games.add({ title: 'One' });
  const two = await journal.games.add({ title: 'Two' });
  const door = await journal.entries.add({ gameId: one.id, kind: 'discovery', text: 'Door' });
  expect(await journal.entries.list(two.id)).toEqual([]);
  await expect(
    journal.entries.add({ gameId: two.id, kind: 'todo', text: 'Key', sourceId: door.id }),
  ).rejects.toThrow('same game');
  expect(await journal.entries.list(two.id)).toEqual([]);
  await journal.close();
});

it('finishing a to-do leaves the note it came from open', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const door = await journal.entries.add({
    gameId,
    kind: 'discovery',
    text: 'Locked door',
    discoveryType: 'lockedDoor',
  });
  const key = await journal.entries.add({ gameId, kind: 'todo', text: 'Find the key', sourceId: door.id });
  const done = await journal.entries.setDone(key.id, true);
  const entries = await journal.entries.list(gameId);
  const { todos, discoveries, finished } = sortEntries(entries);
  expect([texts(todos), texts(discoveries), texts(finished)]).toEqual([
    [],
    ['Locked door'],
    ['Find the key'],
  ]);
  expect(texts(openRelatives(done, entries))).toEqual(['Locked door']);
  await journal.close();
});

it('lists pinned entries first, then the newest', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const first = await journal.entries.add({ gameId, kind: 'note', text: 'First' });
  await journal.entries.add({ gameId, kind: 'note', text: 'Second' });
  await journal.entries.add({ gameId, kind: 'note', text: 'Third' });
  await journal.entries.edit(first.id, { ...first, pinned: true });
  const { notes } = sortEntries(await journal.entries.list(gameId));
  expect(texts(notes)[0]).toBe('First');
  expect(notes).toHaveLength(3);
  await journal.close();
});

it('deletes and brings back an entry', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  const note = await journal.entries.add({ gameId, kind: 'note', text: 'Jump feels floaty' });
  await journal.entries.remove(note.id);
  expect(await journal.entries.list(gameId)).toEqual([]);
  await journal.entries.restore(note.id);
  expect(texts(await journal.entries.list(gameId))).toEqual(['Jump feels floaty']);
  await journal.close();
});

it('deletes a game with its notes, and restores both after a restart', async () => {
  const first = await open('a');
  const game = await first.games.add({ title: 'Tidewatch' });
  await first.entries.add({ gameId: game.id, kind: 'note', text: 'Ask the ferryman' });
  await first.games.setStatus(game.id, { playState: 'playing' });
  await first.games.remove(game.id);
  expect(await first.games.list()).toEqual([]);
  expect(await first.entries.list(game.id)).toEqual([]);
  await expect(first.entries.add({ gameId: game.id, kind: 'note', text: 'Late' })).rejects.toThrow(
    'no longer',
  );
  await first.close();

  const second = await open('b');
  expect(await second.trash.list()).toMatchObject([{ id: game.id, title: 'Tidewatch' }]);
  await second.games.restore(game.id);
  expect(filterGames(await second.games.list(), 'playing')).toHaveLength(1);
  expect(texts(await second.entries.list(game.id))).toContain('Ask the ferryman');
  await second.close();
});

it('refuses an empty entry and starts no playthrough for it', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Moss' });
  await expect(journal.entries.add({ gameId, kind: 'note', text: '  ' })).rejects.toThrow('Write something');
  await journal.close();
  const driver = openNodeDriver(path());
  expect(await driver.all('SELECT id FROM playthroughs', [])).toEqual([]);
  await driver.close();
});
