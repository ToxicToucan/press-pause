import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { GameCard } from '@/components/game-card';
import { PauseMark } from '@/components/icons';
import { Screen } from '@/components/screen';
import { appInfo } from '@/config/app-info';
import { useGames } from '@/state/journal-provider';
import { space } from '@/theme';

const addGame = () => router.push('/add-game');

export default function HomeScreen() {
  const games = useGames();
  if (!games) return <Screen />;

  if (games.length === 0) {
    return (
      <Screen>
        <View style={styles.welcome}>
          <PauseMark size={88} />
          <AppText variant="display">{appInfo.tagline}</AppText>
          <AppText tone="textMuted">
            Start with a game you&apos;re playing, or one you put down ages ago. A title is enough.
          </AppText>
        </View>
        <Button label="Add a game" onPress={addGame} />
      </Screen>
    );
  }

  const [newest, ...others] = games;
  return (
    <Screen>
      <View style={styles.brand}>
        <PauseMark size={28} />
        <AppText variant="title">{appInfo.name}</AppText>
      </View>
      <AppText variant="heading">Latest game</AppText>
      <GameCard game={newest} large />
      {others.length > 0 && (
        <>
          <AppText variant="heading">Added before that</AppText>
          <View style={styles.row}>
            {others.slice(0, 2).map((game) => (
              <View key={game.id} style={styles.half}>
                <GameCard game={game} />
              </View>
            ))}
            {others.length === 1 && <View style={styles.half} />}
          </View>
        </>
      )}
      <Button label="Add a game" kind="secondary" onPress={addGame} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  welcome: { flex: 1, justifyContent: 'center', gap: space.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm + 2 },
  row: { flexDirection: 'row', gap: space.md },
  half: { flexBasis: 0, flexGrow: 1 },
});
