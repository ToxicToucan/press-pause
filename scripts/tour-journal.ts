import { rmSync } from 'node:fs';

import { today } from '@/domain/dates';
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
  await journal.close();
});
