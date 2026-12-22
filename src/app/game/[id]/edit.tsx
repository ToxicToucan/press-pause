import { router, useLocalSearchParams } from 'expo-router';

import { GameForm } from '@/components/game-form';
import { Screen } from '@/components/screen';
import { useGame, useJournal } from '@/state/journal-provider';

export default function EditGameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { games } = useJournal();
  const game = useGame(id);
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });

  if (!game) return <Screen />;
  return (
    <GameForm
      key={game.id}
      heading="Edit game"
      game={game}
      onCancel={close}
      onSave={async (details) => {
        await games.edit(id, details);
        close();
      }}
    />
  );
}
