import { router } from 'expo-router';

import { GameForm } from '@/components/game-form';
import { useJournal } from '@/state/journal-provider';
import { keepFound } from '@/state/lookup';

export default function AddGameScreen() {
  const journal = useJournal();
  return (
    <GameForm
      heading="Add a game"
      onCancel={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      onSave={async (details, found) => {
        const game = await journal.games.add(details);
        // The game is saved by now, so its cover can arrive later or not at all.
        if (found) keepFound(journal, game.id, found).catch(() => undefined);
        router.replace({ pathname: '/game/[id]', params: { id: game.id } });
      }}
    />
  );
}
