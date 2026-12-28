import { useLocalSearchParams } from 'expo-router';

import { AppText } from '@/components/app-text';
import { FormScreen } from '@/components/form-screen';
import { Screen } from '@/components/screen';
import { StartScript } from '@/components/script-tab';
import { backTo, openTab } from '@/components/world-links';
import { useGame } from '@/state/journal-provider';

/** Another script for a game that has one. */
export default function ScriptNewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = useGame(id);
  const close = () => backTo(() => openTab(id, 'script'));
  if (!game) return <Screen />;
  return (
    <FormScreen title={game.title} onCancel={close}>
      <AppText variant="screenTitle">New script</AppText>
      <StartScript gameId={id} onStarted={close} />
    </FormScreen>
  );
}
