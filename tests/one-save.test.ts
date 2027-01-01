/**
 * Everything a player does in one go has to be one save, or a full phone could keep half of it. This counts the
 * saves behind each thing that the random player asks of the journal.
 */

import type { Journal } from '@/storage/journal';
import { openJournal } from '@/storage/journal';

import { fakeTools, useTemporaryJournalPath } from './helpers';
import { openNodeDriver } from './node-driver';
import { dice, Player } from './player';

const path = useTemporaryJournalPath();

it.each([3, 155])('saves everything in one go, seed %i', async (seed) => {
  let saves = 0;
  const driver = openNodeDriver(path());
  const journal = await openJournal(
    {
      ...driver,
      exec: (sql) => {
        if (sql === 'COMMIT') saves++;
        return driver.exec(sql);
      },
    },
    fakeTools(),
  );
  const inParts = new Set<string>();
  let isAsked = false;
  /** The same journal, which notes what took more than one save. What one part asks of another isn't counted again. */
  const watched = <T extends object>(part: T, name: string): T =>
    new Proxy(part, {
      get(target, key) {
        const value: unknown = Reflect.get(target, key);
        const about = `${name}${String(key)}`;
        if (typeof value === 'object' && value && name === '') return watched(value, `${about}.`);
        if (typeof value !== 'function') return value;
        return (...input: unknown[]) => {
          const before = saves;
          const answer: unknown = value.apply(target, input);
          if (isAsked || !(answer instanceof Promise)) return answer;
          isAsked = true;
          return answer.finally(() => {
            isAsked = false;
            if (saves > before + 1) inParts.add(about);
          });
        };
      },
    });
  const player = new Player(watched<Journal>(journal, ''), dice(seed), () => undefined);
  for (let step = 0; step < 300; step++) await player.step();
  await journal.close();
  expect([...inParts]).toEqual([]);
});
