/** Reads a game's page before it is shown, so it opens filled in. */

import { useClosedBoxes } from '@/state/closed-boxes';
import { useGameList, useGamePicture, useGameStart, useRecapOpen, useSections } from '@/state/preferences';
import {
  useCollections,
  useControls,
  useCopies,
  useDescription,
  useEvents,
  useGame,
  useGoings,
  useLinks,
  usePhotos,
  useRuns,
  useSessions,
} from '@/state/records';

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
  usePhotos(id);
  useLinks(id);
  useEvents(id);
  useControls(id);
  useCopies(id);
  useDescription(id);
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
