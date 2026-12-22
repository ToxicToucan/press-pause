import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Cover } from '@/components/cover';
import { openGame } from '@/components/game-card';
import { Panel } from '@/components/panel';
import { Panes } from '@/components/panes';
import { PauseMark } from '@/components/pause-mark';
import { Row } from '@/components/row';
import { Screen } from '@/components/screen';
import { appInfo } from '@/config/app-info';
import { describeDay } from '@/domain/dates';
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
          <PauseMark height={80} />
          <AppText variant="screenTitle">{appInfo.tagline}</AppText>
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
    <Screen wide>
      <View style={styles.brand}>
        <PauseMark />
        <AppText variant="cardTitle">{appInfo.name}</AppText>
      </View>

      <Panes
        first={
          <Panel main label="Latest game" note={describeDay(newest.createdAt)}>
            <View style={styles.latest}>
              <View style={styles.cover}>
                <Cover gameId={newest.id} />
              </View>
              <AppText variant="cardTitle" numberOfLines={6} style={styles.latestTitle}>
                {newest.title}
              </AppText>
            </View>
            <Button
              label="Open"
              accessibilityLabel={`Open ${newest.title}`}
              onPress={() => openGame(newest.id)}
            />
          </Panel>
        }
        second={
          others.length > 0 && (
            <Panel label="Added before that" note={String(others.length)}>
              {others.slice(0, 4).map((game) => (
                <Pressable
                  key={game.id}
                  accessibilityRole="button"
                  accessibilityLabel={game.title}
                  onPress={() => openGame(game.id)}
                  style={({ pressed }) => [styles.other, pressed && styles.pressed]}>
                  <Row label={game.title} value={describeDay(game.createdAt)} />
                </Pressable>
              ))}
            </Panel>
          )
        }
      />

      <Button label="+ Game" accessibilityLabel="Add a game" kind="quiet" onPress={addGame} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  welcome: { flex: 1, justifyContent: 'center', gap: space.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  latest: { flexDirection: 'row', gap: space.md },
  cover: { width: 112 },
  latestTitle: { flex: 1 },
  other: { minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
