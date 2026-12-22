import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { GameCard } from '@/components/game-card';
import type { Game } from '@/domain/game';
import { useGames } from '@/state/journal-provider';
import { space, useStyles, type Theme } from '@/theme';
import { coverGap, rowGap, shelfFor } from '@/theme/shelf';
import { maxContentWidth, useLayout, useScreenInsets } from '@/theme/layout';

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
  const insets = useScreenInsets();
  const styles = useStyles(makeStyles);
  const { columns, contentWidth, rail } = useLayout();
  const { height: windowHeight, fontScale } = useWindowDimensions();
  // Measured once drawn. Until then, a close guess keeps the covers from jumping.
  const [listHeight, setListHeight] = useState<number>();
  if (!games) return <View style={styles.fill} />;

  const bottom = insets.bottom + space.md;
  const sides = { paddingLeft: space.lg + insets.left, paddingRight: space.lg + insets.right };
  const shelf = shelfFor({
    width: contentWidth,
    height: (listHeight ?? windowHeight - insets.top - (rail ? 80 : 160)) - bottom,
    columns,
    titles: games.map((game) => game.title),
    fontScale,
  });

  return (
    <View style={[styles.fill, { paddingTop: insets.top + space.md }]}>
      {/* Outside the list, so the heading can never scroll out of reach. */}
      <View style={[styles.width, styles.header, sides]}>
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
      <FlatList
        onLayout={(event) => setListHeight(event.nativeEvent.layout.height)}
        contentContainerStyle={[styles.width, styles.rows, sides, { paddingBottom: bottom }]}
        // Rows are built here because FlatList can't change numColumns while open,
        // and unfolding the phone does exactly that.
        data={toRows(games, shelf.columns)}
        keyExtractor={(row) => row[0].id}
        renderItem={({ item: row }) => (
          <View style={styles.row}>
            {row.map((game) => (
              <View key={game.id} style={{ width: shelf.coverWidth }}>
                <GameCard game={game} compact={shelf.compact} titleLines={shelf.titleLines} />
              </View>
            ))}
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <AppText tone="textMuted">
              Every game you add shows up here, whether you&apos;re playing it or saving it for later.
            </AppText>
            <Button label="Add a game" onPress={addGame} />
          </View>
        }
      />
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.background },
    width: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
    header: { flexDirection: 'row', alignItems: 'center', paddingBottom: rowGap },
    headerText: { flex: 1 },
    rows: { gap: rowGap },
    empty: { gap: space.lg },
    row: { flexDirection: 'row', gap: coverGap },
  });
