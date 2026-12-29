import { today } from '@/domain/basics/dates';
import type { PlayState } from '@/domain/games/game';
import { nowPlaying } from '@/domain/games/library';
import { openJournal, type Journal } from '@/storage/journal';
import { migrations } from '@/storage/migrations';

import { digest, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();

/** A journal whose clock the test sets. */
async function openAt(first: string) {
  const clock = { now: new Date(first) };
  let count = 0;
  const journal = await openJournal(openNodeDriver(path()), {
    now: () => clock.now,
    newId: () => `id-${++count}`,
    digest,
  });
  const goTo = (day: string) => {
    clock.now = new Date(`${day}T12:00:00`);
  };
  return { ...journal, goTo };
}

const told = async ({ games }: Pick<Journal, 'games'>) =>
  (await games.listStateChanges()).map(({ was, state, at, source }) =>
    [was, state, today(new Date(at)), source].join(' '),
  );

it('keeps every change of play state with its day, and the day a game was beaten', async () => {
  const { games, goTo } = await openAt('2026-03-02T12:00:00');
  const { id } = await games.add({ title: 'Tidewatch' });
  await games.setStatus(id, { playState: 'playing' });
  goTo('2026-04-10');
  await games.setStatus(id, { playState: 'onHold' });
  // Something else about the game is no change of state.
  await games.setStatus(id, { rating: { score: 4 * 20, as: 'stars' }, playState: 'onHold' });
  goTo('2026-06-20');
  await games.setStatus(id, { playState: 'beaten' });
  expect(await told({ games })).toEqual([
    'notStarted playing 2026-03-02 hand',
    'playing onHold 2026-04-10 hand',
    'onHold beaten 2026-06-20 hand',
  ]);
  expect((await games.find(id))?.finishedOn).toBe('2026-06-20');
  // Playing on months later doesn't take the ending away, and neither does beating it again.
  goTo('2026-09-01');
  await games.setStatus(id, { playState: 'playing' });
  await games.setStatus(id, { playState: 'beaten' });
  expect((await games.find(id))?.finishedOn).toBe('2026-06-20');
});

it('leaves the day empty for a game that was beaten before it was added', async () => {
  const { games, playTime, goTo } = await openAt('2026-03-02T12:00:00');
  const old = await games.add({ title: 'Glass Orchard' });
  expect((await games.setStatus(old.id, { playState: 'beaten' })).finishedOn).toBeNull();
  // The change itself is kept, so nothing is lost.
  expect(await told({ games })).toEqual(['notStarted beaten 2026-03-02 hand']);

  const played = await games.add({ title: 'Saltlight' });
  await playTime.start(played.id);
  goTo('2026-03-05');
  expect((await games.setStatus(played.id, { playState: 'beaten' })).finishedOn).toBe('2026-03-05');
  expect((await told({ games })).slice(1)).toEqual([
    'notStarted playing 2026-03-02 session',
    'playing beaten 2026-03-05 hand',
  ]);
});

it('takes a slip back, with Undo or by picking another state the same day', async () => {
  const { games, goTo } = await openAt('2026-03-02T12:00:00');
  const { id } = await games.add({ title: 'Tidewatch' });
  await games.setStatus(id, { playState: 'playing' });
  await games.setStatus(id, { playState: 'beaten' });
  await games.undoState(id, 'playing');
  expect(await told({ games })).toEqual(['notStarted playing 2026-03-02 hand']);
  expect(await games.find(id)).toMatchObject({ playState: 'playing', finishedOn: null });

  await games.setStatus(id, { playState: 'beaten' });
  await games.setStatus(id, { playState: 'playing' });
  expect((await games.find(id))?.finishedOn).toBeNull();

  // Undo of leaving Beaten brings the day back that went with it.
  await games.setStatus(id, { playState: 'beaten' });
  await games.setStatus(id, { playState: 'dropped' });
  await games.undoState(id, 'beaten');
  expect(await games.find(id)).toMatchObject({
    playState: 'beaten',
    finishedOn: '2026-03-02',
  });
  await games.setStatus(id, { playState: 'playing' });

  // A day the player wrote stays through all of it.
  await games.setStatus(id, { finishedOn: '2025-12-24' });
  await games.setStatus(id, { playState: 'beaten' });
  await games.undoState(id, 'playing');
  expect((await games.find(id))?.finishedOn).toBe('2025-12-24');

  // Undo that comes late still brings the state back.
  goTo('2026-03-04');
  await games.setStatus(id, { playState: 'onHold' });
  await games.setStatus(id, { playState: 'dropped' });
  await games.undoState(id, 'playing');
  expect((await games.find(id))?.playState).toBe('playing');
});

it('doesn’t fill in a day the player took out, when leaving Beaten is undone', async () => {
  const { games } = await openAt('2026-03-02T12:00:00');
  const { id } = await games.add({ title: 'Tidewatch' }, { playState: 'playing' });
  await games.setStatus(id, { playState: 'beaten' });
  await games.setStatus(id, { finishedOn: null });
  await games.setStatus(id, { playState: 'playing' });
  await games.undoState(id, 'beaten');
  expect(await games.find(id)).toMatchObject({ playState: 'beaten', finishedOn: null });
});

it('keeps the order of Now playing after Undo', async () => {
  const { games, many, goTo } = await openAt('2026-03-02T12:00:00');
  const older = await games.add({ title: 'Tidewatch' });
  const newer = await games.add({ title: 'Saltlight' });
  await games.setStatus(older.id, { playState: 'playing' });
  goTo('2026-03-03');
  await games.setStatus(newer.id, { playState: 'playing' });
  const first = async () => nowPlaying(await games.list(), undefined, []).map(({ title }) => title);
  expect(await first()).toEqual(['Saltlight', 'Tidewatch']);

  goTo('2026-03-04');
  await games.setStatus(older.id, { playState: 'dropped' });
  await games.undoState(older.id, 'playing');
  expect(await first()).toEqual(['Saltlight', 'Tidewatch']);
  const undo = await many.change([newer.id, older.id], {
    playState: 'dropped',
  });
  await undo();
  expect(await first()).toEqual(['Saltlight', 'Tidewatch']);
});

it('keeps playthroughs apart, and switching between them is no change', async () => {
  const { games, playthroughs, trash, goTo } = await openAt('2026-03-02T12:00:00');
  const { id } = await games.add({ title: 'Tidewatch' });
  await games.setStatus(id, { playState: 'playing' });
  await games.setStatus(id, { playState: 'beaten' });
  goTo('2026-08-01');
  const { id: second, before } = await playthroughs.start(id, {
    kind: 'replay',
    name: null,
    keepLinks: false,
  });
  await playthroughs.switchTo(before);
  await playthroughs.switchTo(second);
  const changes = await games.listStateChanges();
  expect(changes.map(({ playthroughId, state, source }) => [playthroughId, state, source])).toEqual([
    [before, 'playing', 'hand'],
    [before, 'beaten', 'hand'],
    [second, 'playing', 'playthrough'],
  ]);
  await playthroughs.remove(second);
  expect(await games.listStateChanges()).toHaveLength(2);
  await trash.erase('run', second);
  await games.remove(id);
  expect(await games.listStateChanges()).toEqual([]);
  await trash.erase('game', id);
  expect(await games.list()).toEqual([]);
});

it('starts from the newest change that an older journal or backup still knows', async () => {
  const at = "'2026-12-01T10:00:00.000Z'";
  const old = openNodeDriver(path());
  await old.exec(`${migrations.slice(0, 24).join('\n')} PRAGMA user_version = 24;`);
  for (const [id, state] of [
    ['a', 'beaten'],
    ['b', 'notStarted'],
  ] satisfies [string, PlayState][]) {
    await old.exec(`
      INSERT INTO games (id, title, created_at, updated_at) VALUES ('${id}', 'Game ${id}', ${at}, ${at});
      INSERT INTO editions (id, game_id, created_at, updated_at) VALUES ('e${id}', '${id}', ${at}, ${at});
      INSERT INTO library_entries (game_id, created_at, updated_at) VALUES ('${id}', ${at}, ${at});
      UPDATE library_entries SET play_state = '${state}' WHERE game_id = '${id}';
    `);
  }
  await old.close();
  const journal = await openAt('2026-12-05T12:00:00');
  const expected = [' beaten 2026-12-01 before'];
  expect(await told(journal)).toEqual(expected);

  // The same rows as the version before this one would have written them.
  const file = JSON.parse(await journal.backup.create());
  for (const table of ['state_changes', 'finishes', 'badges']) {
    delete file.tables[table];
    delete file.counts[table];
    delete file.hashes[table];
  }
  await journal.backup.restore(JSON.stringify({ ...file, schema: 24 }));
  expect(await told(journal)).toEqual(expected);

  // And a new backup brings all of them along.
  await journal.games.setStatus('b', { playState: 'playing' });
  const text = await journal.backup.create();
  await journal.games.setStatus('b', { playState: 'dropped' });
  await journal.backup.restore(text);
  expect(await told(journal)).toEqual([...expected, 'notStarted playing 2026-12-05 hand']);
});
