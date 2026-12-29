/** Which playthrough is open. */

import { runTitle } from '@/domain/games/playthrough';
import { useRuns } from '@/state/records';

import { LinkRow } from '@/components/ui/link-row';
import { openRuns } from '@/components/journal/world-links';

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
