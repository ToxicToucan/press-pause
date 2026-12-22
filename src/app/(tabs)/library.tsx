import { router } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { GameCard } from '@/components/game-card';
import { IconButton } from '@/components/icon-button';
import { useGames } from '@/state/journal-provider';
import { colors, maxContentWidth, space } from '@/theme';

const addGame = () => router.push('/add-game');

export default function LibraryScreen() {
  const games = useGames();
  const insets = useSafeAreaInsets();
  if (!games) return <View style={styles.fill} />;

  // An empty last cell keeps a single leftover cover the same width as the rest.
  const cells = games.length % 2 === 1 ? [...games, null] : games;

  return (
    <FlatList
      style={styles.fill}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space.md }]}
      data={cells}
      keyExtractor={(game) => game?.id ?? 'spacer'}
      numColumns={2}
      columnWrapperStyle={styles.row}
      renderItem={({ item }) => (
        <View style={styles.half}>
          {item && <GameCard game={item} />}
        </View>
      )}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.headerText}>
            <AppText variant="display">Library</AppText>
            {games.length > 0 && (
              <AppText variant="caption">
                {games.length === 1 ? '1 game' : `${games.length} games`}
              </AppText>
            )}
          </View>
          {games.length > 0 && <IconButton icon="plus" label="Add a game" onPress={addGame} />}
        </View>
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <AppText tone="textMuted">
            Every game you add shows up here, whether you&apos;re playing it or saving it for later.
          </AppText>
          <Button label="Add a game" onPress={addGame} />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  content: {
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: space.lg,
    paddingBottom: space.xl,
    gap: space.md,
  },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: space.sm },
  headerText: { flex: 1 },
  empty: { gap: space.lg },
  row: { gap: space.md },
  half: { flexBasis: 0, flexGrow: 1 },
});
