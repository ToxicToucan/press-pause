import type { Counter } from '@/domain/journal/counter';
import { noCounter } from '@/domain/journal/counter';
import { narrate, toListenMode, type ListenMode } from '@/domain/listen/narration';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';

const path = useTemporaryJournalPath();
const open = () => openJournal(openNodeDriver(path()), fakeTools());

const spiders = (counter: Partial<Counter> = {}) => ({
  kind: 'todo' as const,
  text: 'Kill gold spiders',
  counter: { ...noCounter, count: 17, step: 1, ...counter },
  reminders: [{ id: null, at: 20, text: 'Visit Spider Faces' }],
});

async function read(journal: Awaited<ReturnType<typeof open>>, gameId: string, mode: ListenMode) {
  const [sessions, entries, places] = await Promise.all([
    journal.sessions.list(gameId),
    journal.entries.list(gameId),
    journal.places.list(gameId),
  ]);
  return narrate(mode, sessions, entries, places);
}
const words = async (...from: Parameters<typeof read>) => (await read(...from)).map(({ text }) => text);

it('M: says how many are left until the reminder, and never a hidden total or reward', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Lantern Hollow' });
  await journal.sessions.add({
    id: 'stop',
    gameId,
    place: 'Kakariko Village > Well',
    doing: null,
    nextStep: 'Look behind the waterfall',
    accomplished: null,
    notes: null,
    playedAt: '2026-01-01T12:00:00.000Z',
    minutes: 30,
  });
  const goal = await journal.entries.add({ gameId, ...spiders({ target: 100, unit: 'gold spiders' }) });
  expect(await words(journal, gameId, 'quick')).toEqual([
    'You stopped in Kakariko Village, Well.',
    'Where you were going: Look behind the waterfall.',
    'Kill gold spiders. You recorded 17 out of 100 gold spiders. 3 more to reach 20, then: Visit Spider Faces.',
  ]);

  await journal.hidden.set(gameId, 'entry', goal.id, { parts: ['target', 'steps'], label: null });
  for (const mode of ['quick', 'standard', 'objectives'] as const) {
    const said = (await words(journal, gameId, mode)).join(' ');
    expect(said).toContain('Kill gold spiders. You recorded 17. 3 more to reach 20.');
    expect(said).not.toMatch(/100|Spider Faces/);
  }
  // Every line that says something of the player's leads back to it.
  const quick = await read(journal, gameId, 'quick');
  expect(quick.at(-1)?.source).toEqual({ kind: 'entry', id: goal.id });
  expect(quick.map(({ source }) => source?.kind)).toEqual(['session', 'session', 'entry']);
  await journal.close();
});

it('keeps to-dos and discoveries apart, and skips finished and deleted ones', async () => {
  const journal = await open();
  const { id: gameId } = await journal.games.add({ title: 'Tidewatch' });
  expect(await words(journal, gameId, 'quick')).toEqual([]);
  expect(await words(journal, gameId, 'objectives')).toEqual([]);

  await journal.entries.add({
    gameId,
    kind: 'discovery',
    text: 'A sealed door! https://example.com/a?b=1',
    place: 'Castle > East Hall',
    needsReturn: true,
  });
  const done = await journal.entries.add({ gameId, kind: 'todo', text: 'Find the key' });
  await journal.entries.setDone(done.id, true);
  for (let at = 1; at <= 10; at++) await journal.entries.add({ gameId, kind: 'todo', text: `Errand ${at}` });

  expect(await words(journal, gameId, 'discoveries')).toEqual([
    'Still to solve.',
    'A sealed door! a link. In Castle, East Hall. You wanted to go back.',
  ]);
  const todos = await words(journal, gameId, 'objectives');
  expect(todos).toHaveLength(10);
  expect(todos.at(-1)).toBe('And 2 more in your journal.');
  expect(todos.join()).not.toContain('Find the key');
  await journal.close();
});

it('falls back to the quick one for a way of listening it does not know', () => {
  expect(toListenMode(null)).toBe('quick');
  expect(toListenMode('discoveries')).toBe('discoveries');
  expect(toListenMode('toString')).toBe('quick');
});
