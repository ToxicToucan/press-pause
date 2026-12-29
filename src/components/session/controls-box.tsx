/** The box with a game's controls. */

import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { linesOf } from '@/domain/journal/controls';
import { useControls } from '@/state/records';
import { space } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/page/panel';

export const writeControls = (id: string) => router.push({ pathname: '/game/[id]/controls', params: { id } });

function Lines({ lines }: { lines: string[] }) {
  return (
    <View style={styles.lines}>
      {lines.map((line, index) => (
        <AppText key={`${index}-${line}`}>{line}</AppText>
      ))}
    </View>
  );
}

/** What the buttons do, as a box on the game's page and on Welcome back. */
export function ControlsBox({ gameId }: { gameId: string }) {
  const lines = linesOf(useControls(gameId));
  const change = () => writeControls(gameId);
  if (lines.length === 0) {
    return (
      <Panel label="Controls">
        <AppText variant="small">
          What each button does, one on each line. For coming back months later.
        </AppText>
        <Button label="+ Controls" kind="quiet" onPress={change} />
      </Panel>
    );
  }
  return (
    <Panel label="Controls" note={String(lines.length)} menu={[{ label: 'Change', onPress: change }]}>
      <Lines lines={lines} />
      <Button label="Change" kind="quiet" small accessibilityLabel="Change the controls" onPress={change} />
    </Panel>
  );
}

const styles = StyleSheet.create({ lines: { gap: space.sm } });
