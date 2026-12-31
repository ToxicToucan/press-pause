/** Starts another script. */

import { useLocalSearchParams } from 'expo-router';

import { leavePage } from '@/components/page/leave-page';
import { AppText } from '@/components/ui/app-text';
import { FormScreen } from '@/components/page/form-screen';
import { Screen } from '@/components/page/screen';
import { StartScript } from '@/components/scripts/script-tab';
import { openTab } from '@/components/journal/game-routes';
import { useGame } from '@/state/records';

/** Another script for a game that has one. */
export default function ScriptNewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = useGame(id);
  const close = () => leavePage(() => openTab(id, 'script'));
  if (!game) return <Screen />;
  return (
    <FormScreen title={game.title} onCancel={close}>
      <AppText variant="screenTitle">New script</AppText>
      <StartScript gameId={id} onStarted={close} />
    </FormScreen>
  );
}
