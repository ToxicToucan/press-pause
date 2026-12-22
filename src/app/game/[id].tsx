import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { BackLink } from '@/components/back-link';
import { Button } from '@/components/button';
import { Cover } from '@/components/cover';
import { Panel } from '@/components/panel';
import { Panes } from '@/components/panes';
import { Screen } from '@/components/screen';
import { useGame } from '@/state/journal-provider';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/library'));

const formatDay = (instant: string) =>
  new Date(instant).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const game = useGame(id);

  if (game === undefined) return <Screen />;
  if (game === null) {
    return (
      <Screen>
        <AppText variant="screenTitle">This game isn&apos;t in your library</AppText>
        <Button label="Go to Library" onPress={() => router.replace('/library')} />
      </Screen>
    );
  }

  return (
    <Screen wide>
      <BackLink onPress={goBack} />
      <View>
        <AppText variant="screenTitle">{game.title}</AppText>
        <AppText variant="small">Added {formatDay(game.createdAt)}</AppText>
      </View>
      <Panes
        first={
          <View style={styles.cover}>
            <Cover gameId={game.id} />
          </View>
        }
        second={
          <Panel label="Journal">
            <AppText tone="textMuted">
              Notes, objectives and discoveries for this game are coming in the next builds.
            </AppText>
          </Panel>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  cover: { width: '100%', maxWidth: 300 },
});
