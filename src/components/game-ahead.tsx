import { useClosedBoxes } from '@/state/closed-boxes';
import {
  useCollections,
  useControls,
  useCopies,
  useGame,
  useGameList,
  useGamePicture,
  useGameStart,
  useGoings,
  useRecapOpen,
  useRuns,
  useSections,
  useSessions,
} from '@/state/journal-provider';

import { useGameTabs } from './game-tabs';

/**
 * Reads what the page of a game shows, while its box is still on its way there. The answers are kept, so the
 * page opens filled in and never stays empty for a moment. Draws nothing.
 */
export function GameAhead({ id }: { id: string }) {
  const game = useGame(id);
  useGameTabs(game);
  useSessions(id);
  useGoings(id);
  useControls(id);
  useCopies(id);
  useRuns(id);
  useCollections();
  useGameStart();
  useGamePicture();
  useGameList();
  useSections();
  useRecapOpen();
  useClosedBoxes();
  return null;
}
