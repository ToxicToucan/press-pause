/** How the games on Home's shelves stand. */

import { useState } from 'react';

import type { LibraryFilter } from '@/domain/games/library';
import { onShelf, type Pose } from '@/domain/shelves/shelf';

import { useJournal } from './journal-context';
import { usePlacements } from './records';
import { buzz } from './haptics';
import { play } from './sounds';

type Stand = { pose?: Pose; apart?: boolean };

/** How the games on each shelf stand, and changing that. Shows at once, before it is saved. */
export function useShelfPoses(onFailed: (again: () => void) => void) {
  const { shelves } = useJournal();
  const saved = usePlacements();
  const [early, setEarly] = useState<Record<string, Stand>>({});
  /** Counts the changes of each game. A quick second one stays shown when the first is done. */
  const [changes] = useState(() => new Map<string, number>());
  const show = (keys: string[], stand: Stand | null) =>
    setEarly((now) => {
      const next = { ...now };
      for (const key of keys) {
        if (stand) next[key] = { ...next[key], ...stand };
        else delete next[key];
      }
      return next;
    });
  const change = (shelf: LibraryFilter, ids: string[], stand: Stand, save: () => Promise<void>) => {
    const keys = ids.map((id) => `${shelf}/${id}`);
    const counts = new Map(keys.map((key) => [key, (changes.get(key) ?? 0) + 1]));
    for (const [key, count] of counts) changes.set(key, count);
    const done = () =>
      show(
        keys.filter((key) => changes.get(key) === counts.get(key)),
        null,
      );
    show(keys, stand);
    save().then(
      // By then the screen has read it again.
      () => setTimeout(done, 1000),
      () => {
        done();
        onFailed(() => change(shelf, ids, stand, save));
      },
    );
  };
  /** Stands them on another shelf as they were carried there, without a sound of its own. */
  const stand = (shelf: LibraryFilter, ids: string[], pose: Pose) =>
    change(shelf, ids, { pose }, () => shelves.turn(shelf, ids, pose));
  const turn = (shelf: LibraryFilter, ids: string[], pose: Pose) => {
    buzz('pick');
    play('turn');
    stand(shelf, ids, pose);
  };
  if (!saved) return null;
  return {
    of: (shelf: LibraryFilter): ((id: string) => Pose) => {
      const placed = onShelf(saved, shelf);
      return (id) => early[`${shelf}/${id}`]?.pose ?? placed.get(id)?.pose ?? 'cover';
    },
    /** Which ones lie beside a stack instead of on it. */
    apartOn: (shelf: LibraryFilter): ((id: string) => boolean) => {
      const placed = onShelf(saved, shelf);
      return (id) => early[`${shelf}/${id}`]?.apart ?? placed.get(id)?.apart ?? false;
    },
    turn,
    stand,
    setApart: (shelf: LibraryFilter, id: string, apart: boolean) =>
      change(shelf, [id], { apart }, () => shelves.setApart(shelf, id, apart)),
  };
}
