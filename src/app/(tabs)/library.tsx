import { router } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { GameCard } from '@/components/game-card';
import { useVariant } from '@/debug/tour';
import type { Game } from '@/domain/game';
import { useGames } from '@/state/journal-provider';
import { space, useStyles, type Theme } from '@/theme';
import { maxContentWidth, useLayout } from '@/theme/layout';

const addGame = () => router.push('/add-game');

function toRows(games: Game[], columns: number): Game[][] {
  const rows: Game[][] = [];
  for (let start = 0; start < games.length; start += columns) {
    rows.push(games.slice(start, start + columns));
  }
  return rows;
}

export default function LibraryScreen() {
  const games = useGames();
  const insets = useSafeAreaInsets();
  const styles = useStyles(makeStyles);
  const { columns, rail } = useLayout();
  const variant = useVariant();
  if (!games) return <View style={styles.fill} />;

  const list = (
    <FlatList
      style={styles.fill}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: insets.top + space.md,
          paddingLeft: space.lg + (rail ? 0 : insets.left),
          paddingRight: space.lg + insets.right,
        },
      ]}
      // Rows are built here because FlatList can't change numColumns while open,
      // and unfolding the phone does exactly that.
      data={toRows(games, columns)}
      keyExtractor={(row) => row[0].id}
      renderItem={({ item: row }) => (
        <View style={styles.row}>
          {Array.from({ length: columns }, (_, index) => (
            <View key={row[index]?.id ?? index} style={styles.cell}>
              {row[index] && <GameCard game={row[index]} />}
            </View>
          ))}
        </View>
      )}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.headerText}>
            <AppText variant="screenTitle">Library</AppText>
            {games.length > 0 && (
              <AppText variant="small">{games.length === 1 ? '1 game' : `${games.length} games`}</AppText>
            )}
          </View>
          {games.length > 0 && (
            <Button label="+ Game" accessibilityLabel="Add a game" kind="quiet" onPress={addGame} />
          )}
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
  if (variant !== 'shielded') return list;
  return (
    <View style={styles.fill}>
      <View collapsable={false} />
      {list}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.background },
    content: {
      width: '100%',
      maxWidth: maxContentWidth,
      alignSelf: 'center',
      paddingBottom: space.xl,
      gap: space.lg,
    },
    header: { flexDirection: 'row', alignItems: 'center' },
    headerText: { flex: 1 },
    empty: { gap: space.lg },
    row: { flexDirection: 'row', gap: 16 },
    cell: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  });
