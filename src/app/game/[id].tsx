import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Cover } from '@/components/cover';
import { IconButton } from '@/components/icon-button';
import { Screen } from '@/components/screen';
import { useGame } from '@/state/journal-provider';
import { space } from '@/theme';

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
        <AppText variant="title">This game isn&apos;t in your library</AppText>
        <Button label="Go to Library" onPress={() => router.replace('/library')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <IconButton icon="back" label="Back" onPress={goBack} />
      <View style={styles.cover}>
        <Cover game={game} size="large" />
      </View>
      <View style={styles.details}>
        <AppText variant="title">{game.title}</AppText>
        <AppText variant="caption">Added {formatDay(game.createdAt)}</AppText>
      </View>
      <AppText tone="textMuted">Notes, objectives and discoveries for this game are coming in the next builds.</AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cover: { width: '78%', maxWidth: 340, alignSelf: 'center' },
  details: { gap: space.xs },
});
