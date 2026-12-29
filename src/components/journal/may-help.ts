/**
 * Says when something new, or something that just got done, may be what an older note or a door was
 * waiting for. The page of that thing lists them, in try-here.tsx.
 */

import { doorSpot, triesFor } from '@/domain/journal/try-here';
import type { Entry } from '@/domain/journal/entry';
import type { Journal } from '@/storage/journal';

/** How many notes and doors these may help with. It is only a hint, so when it can't be read there are none. */
export async function countSpots(
  { entries, maps, goings }: Pick<Journal, 'entries' | 'maps' | 'goings'>,
  gameId: string,
  ids: string[],
): Promise<number> {
  try {
    const [all, drawn, notHere] = await Promise.all([
      entries.list(gameId),
      maps.list(gameId),
      goings.notHere(gameId),
    ]);
    const spots = all
      .filter(({ id }) => ids.includes(id))
      .flatMap((entry) => {
        const { doors, notes } = triesFor(entry, all, drawn, notHere);
        return [...doors.map((shut) => JSON.stringify(doorSpot(shut))), ...notes.map(({ id }) => id)];
      });
    return new Set(spots).size;
  } catch {
    return 0;
  }
}

/** What decides whether something may help: once this changes, it is worth looking again. */
export const whatItIs = ({ kind, discoveryType, text, aliases }: Entry) =>
  JSON.stringify([kind, discoveryType, text, aliases]);

export const inSpots = (count: number) => `in ${count} ${count === 1 ? 'spot' : 'spots'} you wrote down`;

/** The message about a save, with that at its end when there is something to say. */
export async function withSpots(
  message: string,
  journal: Parameters<typeof countSpots>[0],
  gameId: string,
  ids: string[],
): Promise<string> {
  const count = await countSpots(journal, gameId, ids);
  return count === 0 ? message : `${message}. It may help ${inSpots(count)}`;
}
