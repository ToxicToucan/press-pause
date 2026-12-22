import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { GameCard, GameRow } from '@/components/game-card';
import { useGameMenu } from '@/components/game-menu';
import type { Game } from '@/domain/game';
import { filterGames, usefulFilters, type LibraryFilter } from '@/domain/library';
import { useGames, useJournal, useLibraryView } from '@/state/journal-provider';
import { space, useStyles, type Theme } from '@/theme';
import { gapFor, rowGap, shelfFor } from '@/theme/shelf';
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
  const { settings } = useJournal();
  const games = useGames();
  const view = useLibraryView();
  const menu = useGameMenu();
  const insets = useScreenInsets();
  const styles = useStyles(makeStyles);
  const { columns, contentWidth, rail, twoPane } = useLayout();
  const { height: windowHeight, fontScale } = useWindowDimensions();
  // Measured once drawn. Until then, a close guess keeps the covers from jumping.
  const [listHeight, setListHeight] = useState<number>();
  const [filter, setFilter] = useState<LibraryFilter>('all');
  if (!games || !view) return <View style={styles.fill} />;

  const shown = filterGames(games, filter);
  const filters = usefulFilters(games, filter);
  const titleCount = (title: string) => games.filter((game) => game.title === title).length;
  const isList = view === 'list';
  const bottom = insets.bottom + space.md;
  const sides = { paddingLeft: space.lg + insets.left, paddingRight: space.lg + insets.right };
  const shelf = shelfFor({
    width: contentWidth,
    height: (listHeight ?? windowHeight - insets.top - (rail ? 130 : 210)) - bottom,
    columns,
    titles: shown.map((game) => game.title),
    fontScale,
  });

  return (
    <View style={[styles.fill, { paddingTop: insets.top + space.md }]}>
      {/* Outside the list, so the heading can never scroll out of reach. */}
      <View style={[styles.width, styles.header, sides]}>
        <View style={styles.headerText}>
          <AppText variant="screenTitle">Library</AppText>
          {games.length > 0 && (
            <AppText variant="small">{shown.length === 1 ? '1 game' : `${shown.length} games`}</AppText>
          )}
        </View>
        {games.length > 0 && (
          <View style={styles.actions}>
            <Button
              label={isList ? 'Covers' : 'List'}
              accessibilityLabel={isList ? 'Show covers' : 'Show a list without covers'}
              kind="quiet"
              small
              onPress={() => settings.set('libraryView', isList ? 'covers' : 'list')}
            />
            <Button label="+ Game" accessibilityLabel="Add a game" kind="quiet" small onPress={addGame} />
          </View>
        )}
      </View>
      {menu.failed && (
        <AppText tone="danger" style={sides}>
          That didn&apos;t save. Try again.
        </AppText>
      )}
      {games.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="radiogroup"
          style={[styles.width, styles.filters]}
          contentContainerStyle={[styles.filterRow, sides]}>
          {filters.map(({ id, label, count }) => (
            <Chip
              key={id}
              role="radio"
              label={`${label} ${count}`}
              accessibilityLabel={`${label}, ${count === 1 ? '1 game' : `${count} games`}`}
              selected={id === filter}
              onPress={() => setFilter(id)}
            />
          ))}
        </ScrollView>
      )}
      <FlatList
        onLayout={(event) => setListHeight(event.nativeEvent.layout.height)}
        contentContainerStyle={[
          styles.width,
          styles.rows,
          isList && styles.list,
          sides,
          { paddingBottom: bottom },
        ]}
        // Rows are built here because FlatList can't change numColumns while open,
        // and unfolding the phone does exactly that.
        data={toRows(shown, isList ? (twoPane ? 2 : 1) : shelf.columns)}
        keyExtractor={(row) => row[0].id}
        renderItem={({ item: row }) =>
          isList ? (
            <View style={[styles.row, { gap: space.sm }]}>
              {row.map((game) => (
                <GameRow key={game.id} game={game} onMenu={() => menu.open(game)} />
              ))}
            </View>
          ) : (
            <View style={[styles.row, { gap: gapFor(shelf, contentWidth) }]}>
              {row.map((game) => (
                <View key={game.id} style={{ width: shelf.coverWidth }}>
                  <GameCard
                    game={game}
                    compact={shelf.compact}
                    titleLines={shelf.titleLines}
                    shared={titleCount(game.title) > 1}
                    onMenu={() => menu.open(game)}
                  />
                </View>
              ))}
            </View>
          )
        }
        ListEmptyComponent={
          games.length > 0 ? (
            <AppText tone="textMuted">Nothing here right now.</AppText>
          ) : (
            <View style={styles.empty}>
              <AppText tone="textMuted">
                Every game you add shows up here, whether you&apos;re playing it or saving it for later.
              </AppText>
              <Button label="Add a game" onPress={addGame} />
            </View>
          )
        }
      />
      {menu.menu}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.background },
    width: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
    header: { flexDirection: 'row', alignItems: 'center', paddingBottom: space.md },
    filters: { flexGrow: 0, flexShrink: 0, marginBottom: rowGap },
    filterRow: { gap: space.sm },
    headerText: { flex: 1 },
    rows: { gap: rowGap },
    list: { gap: space.sm },
    actions: { flexDirection: 'row', gap: space.sm },
    empty: { gap: space.lg },
    row: { flexDirection: 'row' },
  });
