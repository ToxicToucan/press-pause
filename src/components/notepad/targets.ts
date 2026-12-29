import { useMemo } from 'react';

import { targetsOf, type Target } from '@/domain/writing/notepad';
import { useEntries, usePeople, usePlaces } from '@/state/journal-provider';

/** What a link in a game's notes can go to. Null while it loads. */
export function useTargets(gameId: string | null): Target[] | null {
  const entries = useEntries(gameId ?? '');
  const people = usePeople(gameId ?? '');
  const places = usePlaces(gameId ?? '');
  return useMemo(
    () => (entries && people && places ? targetsOf({ entries, people, places }) : null),
    [entries, people, places],
  );
}
