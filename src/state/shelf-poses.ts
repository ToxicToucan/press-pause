import { useState } from 'react';

import type { LibraryFilter } from '@/domain/library';
import { onShelf, type Pose } from '@/domain/shelf';

import { useJournal, usePlacements } from './journal-provider';
import { buzz } from './feel';
import { play } from './sounds';

/** How the games on each shelf stand, and turning them. Shows at once, before it is saved. */
export function useShelfPoses(onFailed: (again: () => void) => void) {
  const { shelves } = useJournal();
  const saved = usePlacements();
  const [early, setEarly] = useState<Record<string, Pose>>({});
  const change = (keys: string[], pose: Pose | null) =>
    setEarly((now) => {
      const next = { ...now };
      for (const key of keys) {
        if (pose) next[key] = pose;
        else delete next[key];
      }
      return next;
    });
  const turn = (shelf: LibraryFilter, ids: string[], pose: Pose) => {
    const keys = ids.map((id) => `${shelf}/${id}`);
    change(keys, pose);
    buzz('pick');
    play('turn');
    shelves.turn(shelf, ids, pose).then(
      // By then the screen has read it again.
      () => setTimeout(() => change(keys, null), 1000),
      () => {
        change(keys, null);
        onFailed(() => turn(shelf, ids, pose));
      },
    );
  };
  if (!saved) return null;
  return {
    of: (shelf: LibraryFilter): ((id: string) => Pose) => {
      const placed = onShelf(saved, shelf);
      return (id) => early[`${shelf}/${id}`] ?? placed.get(id)?.pose ?? 'cover';
    },
    turn,
  };
}

export type ShelfPoses = NonNullable<ReturnType<typeof useShelfPoses>>;
