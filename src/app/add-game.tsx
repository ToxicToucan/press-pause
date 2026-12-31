/** Adds a game. */

import { router, useLocalSearchParams } from 'expo-router';

import { leavePage } from '@/components/page/leave-page';
import { GameForm } from '@/components/game/game-form';
import { useJournal } from '@/state/journal-context';
import { keepFound } from '@/state/lookup';

/** The form for a new game. What comes after saving is here: the cover, the layout, and where to go. */
export default function AddGameScreen() {
  const journal = useJournal();
  /** Set when something from another app waits for this game. */
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  return (
    <GameForm
      heading="Add a game"
      onCancel={() => leavePage('/')}
      onSave={async (details, found, status, look) => {
        const game = await journal.games.add(details, status, look);
        // The game is saved by now, so its cover can arrive later or not at all.
        if (found) keepFound(journal, game.id, found).catch(() => undefined);
        if (shared) router.dismissTo({ pathname: '/shared', params: { game: game.id } });
        else router.replace({ pathname: '/game/[id]', params: { id: game.id } });
      }}
    />
  );
}
