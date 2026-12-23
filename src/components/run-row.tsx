import { runTitle } from '@/domain/playthrough';
import { useRuns } from '@/state/journal-provider';

import { LinkRow } from './link-row';
import { openRuns } from './world-links';

/** Says which playthrough is showing. A game with only one has nothing to say. */
export function RunRow({ gameId }: { gameId: string }) {
  const runs = useRuns(gameId);
  const current = runs?.find(({ isCurrent }) => isCurrent);
  if (!runs || !current || runs.length < 2) return null;
  return (
    <LinkRow
      label={runTitle(current, runs)}
      value={`${runs.length} playthroughs`}
      onPress={() => openRuns(gameId)}
    />
  );
}
