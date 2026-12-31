import { blankAchievement, progressOf, sortAchievements } from '@/domain/journal/achievement';
import { blankEntry } from '@/domain/journal/entry';
import { noCounter } from '@/domain/journal/counter';
import { openJournal } from '@/storage/journal';
import { readableCopy } from '@/storage/readable-copy';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = (prefix?: string) => openJournal(openNodeDriver(path()), fakeTools(prefix));
const noHealing = { ...blankAchievement, title: 'Beat the Moth King without healing' };

async function withGame() {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  return { journal, gameId, list: () => journal.achievements.list(gameId) };
}

it('earns, takes back and earns again, and changes nothing else', async () => {
  const { journal, gameId, list } = await withGame();
  const todo = await journal.entries.add({ ...blankEntry, gameId, kind: 'todo', text: 'Moth King' });
  const id = await journal.achievements.add(gameId, {
    ...noHealing,
    notes: ' No potions ',
    entryId: todo.id,
  });
  const [before] = await list();
  expect(before).toMatchObject({ title: noHealing.title, notes: 'No potions', icon: '🏆', earnedOn: null });
  const game = await journal.games.find(gameId);

  await journal.achievements.setEarned(id, '2026-12-24');
  expect((await list())[0].earnedOn).toBe('2026-12-24');
  await journal.achievements.setEarned(id, null);
  expect((await list())[0]).toEqual({ ...before, updatedAt: expect.any(String) });
  await journal.achievements.setEarned(id, '2026-12-25');
  expect((await list())[0].earnedOn).toBe('2026-12-25');
  // Neither the to-do nor how far the game is moves along.
  expect((await journal.entries.find(todo.id))?.doneAt).toBeNull();
  expect(await journal.games.find(gameId)).toEqual(game);
});

it('belongs to one playthrough only', async () => {
  const { journal, gameId } = await withGame();
  const todo = await journal.entries.add({ ...blankEntry, gameId, kind: 'todo', text: 'Moth King' });
  const id = await journal.achievements.add(gameId, noHealing);
  await journal.achievements.setEarned(id, '2026-12-24');
  await journal.close();

  const sql = openNodeDriver(path());
  await sql.exec(`
    UPDATE playthroughs SET is_current = 0;
    INSERT INTO playthroughs (id, game_id, edition_id, is_current, started_at, created_at, updated_at)
      SELECT 'second', game_id, edition_id, 1, started_at, created_at, updated_at FROM playthroughs;
  `);
  await sql.close();
  const again = await open('b');
  expect(await again.achievements.list(gameId)).toEqual([]);
  expect((await again.search.records()).filter(({ kind }) => kind === 'achievement')).toEqual([]);
  const second = await again.achievements.add(gameId, noHealing);
  await expect(again.achievements.edit(second, { ...noHealing, entryId: todo.id })).rejects.toThrow('to-do');
  await expect(again.achievements.setEarned(id, null)).rejects.toThrow('no longer here');
  expect(await again.achievements.list(gameId)).toMatchObject([{ id: second, earnedOn: null }]);
  await again.close();

  const back = openNodeDriver(path());
  await back.exec(`
    UPDATE playthroughs SET is_current = 0;
    UPDATE playthroughs SET is_current = 1 WHERE id <> 'second';
  `);
  await back.close();
  const first = await open('c');
  expect(await first.achievements.list(gameId)).toMatchObject([{ id, earnedOn: '2026-12-24' }]);
  await first.close();
});

it('shows how far its to-do is, and leaves earning it to the player', async () => {
  const { journal, gameId, list } = await withGame();
  const shells = await journal.entries.add({
    ...blankEntry,
    gameId,
    kind: 'todo',
    text: 'Shells',
    counter: { ...noCounter, count: 9, target: 10 },
  });
  await journal.achievements.add(gameId, noHealing);
  const collector = await journal.achievements.add(gameId, {
    ...noHealing,
    title: 'Shell collector',
    entryId: shells.id,
  });
  expect(progressOf(shells)).toEqual({ label: 'Shells: 9 of 10', fraction: 0.9, isDone: false });

  await journal.entries.addToCount(shells.id, 1);
  const entries = await journal.entries.list(gameId);
  const sorted = sortAchievements(await list(), entries);
  // Ready ones come first, and none is earned by itself.
  expect(sorted.open.map(({ title }) => title)).toEqual(['Shell collector', noHealing.title]);
  expect(sorted.earned).toEqual([]);
  expect(progressOf(entries[0]).isDone).toBe(true);

  // The link waits for a deleted to-do, and other changes don't drop it.
  await journal.entries.remove(shells.id);
  const [, item] = await list();
  await journal.achievements.edit(collector, { ...item, notes: 'By the pier' });
  await journal.entries.restore(shells.id);
  expect((await list())[1]).toMatchObject({ entryId: shells.id, notes: 'By the pier' });
  await journal.entries.remove(shells.id);
  await journal.trash.erase('entry', shells.id);
  expect((await list())[1]).toMatchObject({ title: 'Shell collector', entryId: null });
});

it('says what is wrong with one that can’t be saved', async () => {
  const { journal, gameId, list } = await withGame();
  await expect(journal.achievements.add(gameId, { ...noHealing, title: '  ' })).rejects.toThrow('name');
  await expect(journal.achievements.add(gameId, { ...noHealing, title: 'a'.repeat(101) })).rejects.toThrow(
    'under 100',
  );
  const note = await journal.entries.add({ gameId, kind: 'note', text: 'Rain' });
  await expect(journal.achievements.add(gameId, { ...noHealing, entryId: note.id })).rejects.toThrow('to-do');
  expect(await list()).toEqual([]);
});

it('deletes, brings back and erases one, also with its whole game', async () => {
  const { journal, gameId, list } = await withGame();
  const todo = await journal.entries.add({ ...blankEntry, gameId, kind: 'todo', text: 'Moth King' });
  const id = await journal.achievements.add(gameId, { ...noHealing, entryId: todo.id });
  await journal.achievements.remove(id);
  expect(await list()).toEqual([]);
  expect(await journal.trash.list()).toMatchObject([{ kind: 'achievement', title: noHealing.title }]);
  await journal.trash.restore('achievement', id);
  expect(await list()).toHaveLength(1);
  await journal.achievements.remove(id);
  await journal.trash.erase('achievement', id);
  expect(await journal.trash.list()).toEqual([]);

  await journal.achievements.add(gameId, { ...noHealing, entryId: todo.id });
  await journal.games.remove(gameId);
  await journal.trash.erase('game', gameId);
  const { counts } = JSON.parse(await journal.backup.create()) as { counts: Record<string, number> };
  expect(counts).toMatchObject({ achievements: 0, entries: 0, games: 0 });
});

it('is in the backup, in search and in the readable copy', async () => {
  const { journal, gameId, list } = await withGame();
  const id = await journal.achievements.add(gameId, { ...noHealing, notes: 'No potions' });
  await journal.achievements.setEarned(id, '2026-12-24');
  const before = await list();
  const file = await journal.backup.create();
  await journal.achievements.remove(id);
  expect((await journal.backup.preview(file)).comesBack).toBe('1 achievement');
  await journal.backup.restore(file);
  expect(await list()).toEqual(before);
  expect(await journal.search.records()).toContainEqual(
    expect.objectContaining({ kind: 'achievement', id, title: noHealing.title, texts: ['No potions', null] }),
  );
  const text = await readableCopy(journal, gameId);
  expect(text).toContain('## My own achievements');
  expect(text).toContain(`- [x] ${noHealing.title} (earned 2026-12-24)\n  No potions`);
});

it('gives nothing away about what is hidden', async () => {
  const { journal, gameId, list } = await withGame();
  const todo = await journal.entries.add({ ...blankEntry, gameId, kind: 'todo', text: 'Moth King' });
  const id = await journal.achievements.add(gameId, {
    ...noHealing,
    icon: '👑',
    notes: 'No potions',
    entryId: todo.id,
  });
  await journal.hidden.set(gameId, 'achievement', id, {
    parts: ['title', 'icon', 'notes', 'entry'],
    label: null,
  });
  expect((await list())[0]).toMatchObject({
    title: 'Hidden achievement',
    icon: '🏆',
    notes: null,
    entryId: null,
  });
  const found = (await journal.search.records()).filter(({ kind }) => kind === 'achievement');
  expect(found).toMatchObject([{ title: 'Hidden achievement' }]);
  expect(JSON.stringify(found)).not.toMatch(/healing|potions/);
  expect(await readableCopy(journal, gameId)).not.toContain('achievement');
  expect(await journal.achievements.reveal(id)).toMatchObject({ title: noHealing.title, entryId: todo.id });
  await journal.achievements.remove(id);
  expect((await journal.trash.list())[0].title).toBe('Hidden achievement');
});
