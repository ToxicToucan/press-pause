import { router } from 'expo-router';

import { GameForm } from '@/components/game-form';
import { useJournal } from '@/state/journal-provider';

export default function AddGameScreen() {
  const { games } = useJournal();
  return (
    <GameForm
      heading="Add a game"
      onCancel={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      onSave={async (details) => {
        const game = await games.add(details);
        router.replace({ pathname: '/game/[id]', params: { id: game.id } });
      }}
    />
  );
}
