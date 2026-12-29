/** The form for a game's details. */

import { router, useLocalSearchParams } from 'expo-router';

import { GameForm } from '@/components/game/game-form';
import { Screen } from '@/components/page/screen';
import { useJournal } from '@/state/journal-context';
import { useDescription, useGame } from '@/state/records';
import { keepFound } from '@/state/lookup';

export default function EditGameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const journal = useJournal();
  const game = useGame(id);
  const description = useDescription(id);
  const close = () =>
    router.canGoBack() ? router.back() : router.replace({ pathname: '/game/[id]', params: { id } });

  if (!game || description === undefined) return <Screen />;
  return (
    <GameForm
      key={game.id}
      heading="Edit game"
      game={game}
      description={description}
      onCancel={close}
      onSave={async (details, found) => {
        await journal.games.edit(id, details);
        if (found) keepFound(journal, id, found).catch(() => undefined);
        close();
      }}
    />
  );
}
