/** The form for a game's details. */

import { useLocalSearchParams } from 'expo-router';

import { leaveToGame } from '@/components/page/leave-page';
import { GameForm } from '@/components/game/game-form';
import { Screen } from '@/components/page/screen';
import { useJournal } from '@/state/journal-context';
import { useDescription, useGame } from '@/state/records';
import { keepFound } from '@/state/lookup';

/** The form of a game that exists. Adding a new one uses the same form. */
export default function EditGameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const journal = useJournal();
  const game = useGame(id);
  const description = useDescription(id);
  const close = () => leaveToGame(id);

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
