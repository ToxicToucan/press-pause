import { rmSync } from 'node:fs';

import { today } from '@/domain/basics/dates';
import { blankEntry } from '@/domain/journal/entry';
import { openJournal } from '@/storage/journal';
import { addSampleBasics } from '@/storage/sample';

import { openNodeDriver } from '../tests/node-driver';

/**
 * Writes the made-up journal the simulator tour starts from. Jest runs it only
 * because it can load the app's TypeScript: see scripts/tour.py.
 */
it('writes the journal for the simulator tour', async () => {
  const file = process.env.TOUR_JOURNAL;
  if (!file) throw new Error('Set TOUR_JOURNAL to the file to write.');
  rmSync(file, { force: true });
  let count = 0;
  const { games, ...journal } = await openJournal(openNodeDriver(file), {
    // Later records are newer, and ids are the same every time so links can use them.
    now: () => new Date(Date.now() + count),
    newId: () => `id-${++count}`,
    digest: async () => '',
  });
  expect(await addSampleBasics({ games, ...journal })).toBe('id-1');
  for (const [title, playState] of [
    ['Tidewatch', 'onHold'],
    ['Glass Orchard', 'beaten'],
    ['Copper Moon', 'notStarted'],
    ['Night Ferry', 'started'],
    ['Paper Harbor', 'dropped'],
  ] as const) {
    await games.setStatus((await games.add({ title })).id, { playState });
  }
  // Time and an ending that aren't the sample game's, for the picture of a year.
  const orchard = (await games.list()).find(({ title }) => title === 'Glass Orchard')!;
  await games.setStatus(orchard.id, { finishedOn: today() });
  await journal.sessions.add({
    id: 'orchard-session',
    gameId: orchard.id,
    place: null,
    doing: null,
    nextStep: null,
    accomplished: 'Found the last tree',
    notes: null,
    playedAt: new Date().toISOString(),
    minutes: 95,
  });
  // One that was left for weeks, for Welcome back.
  const harbor = (await games.list()).find(({ title }) => title === 'Paper Harbor')!;
  await journal.sessions.add({
    id: 'harbor-session',
    gameId: harbor.id,
    place: null,
    doing: 'Folding boats',
    nextStep: 'Ask the lighthouse keeper',
    accomplished: null,
    notes: null,
    playedAt: new Date(Date.now() - 49 * 86_400_000).toISOString(),
    minutes: 40,
  });
  await games.setControls(harbor.id, 'Hold circle to fold');
  // Something to do and something shut, for Update and Try it here.
  const ferry = (await games.list()).find(({ title }) => title === 'Night Ferry')!;
  await journal.entries.add({ ...blankEntry, gameId: ferry.id, kind: 'todo', text: 'Follow the buoys' });
  await journal.entries.add({
    ...blankEntry,
    gameId: ferry.id,
    kind: 'discovery',
    text: 'Chest below deck',
    discoveryType: 'mystery',
    needs: 'A small key',
  });
  await journal.close();
});
