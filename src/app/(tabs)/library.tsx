import { TourSpot } from '@/components/tour-spot';
import { router, useScrollToTop } from 'expo-router';
import { useRef, useState } from 'react';
import {
  FlatList,
  SectionList,
  StyleSheet,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Dropdown } from '@/components/dropdown';
import { GameCard, GameRow } from '@/components/game-card';
import { Snap } from '@/components/feel';
import { useGameMenu } from '@/components/game-menu';
import { fitsOnShelf, GameShelf, glowRoom, ShelfHeading } from '@/components/game-shelf';
import type { Game } from '@/domain/game';
import {
  collectionOf,
  filterGames,
  librarySorts,
  sortGames,
  toShelves,
  upNext,
  usefulFilters,
  type LibraryFilter,
  type LibrarySort,
} from '@/domain/library';
import { pickSources } from '@/domain/pick';
import {
  useClosedBoxes,
  useCollections,
  useCoverGlow,
  useGames,
  useJournal,
  useLibrarySort,
  useLibraryView,
} from '@/state/journal-provider';
import { space, useStyles, useTheme, type Theme } from '@/theme';
import { gapFor, rowGap, shelfFor } from '@/theme/shelf';
import { maxContentWidth, useLayout, useScreenInsets } from '@/theme/layout';

const addGame = () => router.push('/add-game');

const sorts = (Object.keys(librarySorts) as LibrarySort[]).map((id) => ({
  id,
  label: librarySorts[id].label,
}));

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
  const sort = useLibrarySort();
  const glow = useCoverGlow();
  const theme = useTheme();
  const collections = useCollections();
  const menu = useGameMenu();
  const closed = useClosedBoxes();
  const insets = useScreenInsets();
  const styles = useStyles(makeStyles);
  const { columns, contentWidth, rail, twoPane } = useLayout();
  const { height: windowHeight, fontScale } = useWindowDimensions();
  // Measured once drawn. Until then, a close guess keeps the covers from jumping.
  const [listHeight, setListHeight] = useState<number>();
  const [filter, setFilter] = useState<LibraryFilter>('all');
  // Tapping Library again goes back to the top.
  const scroller = useRef<ScrollViewInstance>(null);
  useScrollToTop(scroller);
  if (!games || !view || !sort || glow === undefined || !collections || !closed)
    return <View style={styles.fill} />;

  const collectionId = collectionOf(filter);
  const shown = filter === 'upNext' ? upNext(games) : sortGames(filterGames(games, filter), sort);
  const isShared = ({ title }: Game) => games.filter((game) => game.title === title).length > 1;
  const toggleShelf = (id: string) =>
    settings.set(
      'closedBoxes',
      (closed.includes(id) ? closed.filter((other) => other !== id) : [...closed, id]).join(),
    );
  const isList = view === 'list';
  const onShelves = !isList && filter === 'all' && sort !== 'title' && shown.length > 0;
  const bottom = insets.bottom + space.md;
  const sides = { paddingLeft: space.lg + insets.left, paddingRight: space.lg + insets.right };
  const grid = shelfFor({
    width: contentWidth,
    height: (listHeight ?? windowHeight - insets.top - (rail ? 130 : 210)) - bottom - glowRoom,
    columns,
    titles: shown.map((game) => game.title),
    fontScale,
    text: theme,
  });
  const onShelfWidth = Math.round((twoPane ? 124 : 92) * Math.min(1.5, Math.max(1, fontScale)));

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
            <TourSpot step="library">
              <Button label="+ Game" accessibilityLabel="Add a game" kind="quiet" small onPress={addGame} />
            </TourSpot>
          </View>
        )}
      </View>
      {menu.failed && (
        <AppText tone="danger" style={sides}>
          That didn&apos;t save. Try again.
        </AppText>
      )}
      {games.length > 0 && (
        <View style={[styles.width, styles.choices, sides]}>
          <Dropdown
            label="Show"
            options={usefulFilters(games, filter, collections)}
            value={filter}
            onChange={setFilter}
          />
          <Dropdown
            label="Sort"
            options={sorts}
            value={sort}
            onChange={(next) => settings.set('librarySort', next)}
          />
          {filter === 'upNext' && (
            <Button label="Reorder" kind="quiet" small onPress={() => router.push('/up-next')} />
          )}
          {filter in pickSources && (
            <Button
              label="Pick one"
              accessibilityLabel="Pick one for me"
              kind="quiet"
              small
              onPress={() => router.push({ pathname: '/pick', params: { source: filter } })}
            />
          )}
          {collectionId && (
            <Button
              label="Edit"
              accessibilityLabel="Edit this collection"
              kind="quiet"
              small
              onPress={() => router.push({ pathname: '/collection', params: { id: collectionId } })}
            />
          )}
        </View>
      )}
      {onShelves ? (
        <SectionList
          ref={(list) => {
            scroller.current = (list?.getScrollResponder() ?? null) as ScrollViewInstance | null;
          }}
          sections={toShelves(shown).map((shelf) => ({
            ...shelf,
            data: [shelf.games],
          }))}
          keyExtractor={(_, index) => String(index)}
          stickySectionHeadersEnabled
          contentContainerStyle={{ paddingBottom: bottom }}
          renderSectionHeader={({ section: { state, games: onShelf } }) => (
            <View style={styles.cover}>
              <View style={[styles.width, sides]}>
                <ShelfHeading
                  state={state}
                  count={onShelf.length}
                  isClosed={closed.includes(`library.${state}`)}
                  onToggle={() => void toggleShelf(`library.${state}`)}
                  onSeeAll={
                    fitsOnShelf(onShelf.length, onShelfWidth, contentWidth)
                      ? undefined
                      : () => setFilter(state)
                  }
                />
              </View>
            </View>
          )}
          renderItem={({ item, section: { state } }) => (
            <View style={styles.width}>
              <Snap open={!closed.includes(`library.${state}`)}>
                <GameShelf
                  games={item}
                  coverWidth={onShelfWidth}
                  sides={sides}
                  isShared={isShared}
                  onMenu={menu.open}
                />
              </Snap>
            </View>
          )}
        />
      ) : (
        <FlatList
          ref={(list) => {
            scroller.current = (list?.getScrollResponder() ?? null) as ScrollViewInstance | null;
          }}
          onLayout={(event) => setListHeight(event.nativeEvent.layout.height)}
          contentContainerStyle={[
            styles.width,
            isList ? styles.list : styles.rows,
            sides,
            { paddingBottom: bottom },
          ]}
          // Rows are built here because FlatList can't change numColumns while open,
          // and unfolding the phone does exactly that.
          data={toRows(shown, isList ? (twoPane ? 2 : 1) : grid.columns)}
          keyExtractor={(row) => row[0].id}
          renderItem={({ item: row }) =>
            isList ? (
              <View style={[styles.row, { gap: space.sm }]}>
                {row.map((game) => (
                  <GameRow key={game.id} game={game} onMenu={() => menu.open(game)} />
                ))}
              </View>
            ) : (
              <View style={[styles.row, { gap: gapFor(grid, contentWidth) }]}>
                {row.map((game) => (
                  <View key={game.id} style={{ width: grid.coverWidth }}>
                    <GameCard
                      game={game}
                      compact={grid.compact}
                      titleLines={grid.titleLines}
                      shared={isShared(game)}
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
      )}
      {menu.menu}
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1, backgroundColor: colors.background },
    width: { width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' },
    header: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: space.sm,
      paddingBottom: space.md,
    },
    choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingBottom: space.sm },
    // Headings stay on top while their shelf scrolls away under them.
    cover: { backgroundColor: colors.background },
    headerText: { flexGrow: 1, flexShrink: 1 },
    rows: { gap: rowGap, paddingTop: glowRoom },
    list: { gap: space.sm, paddingTop: space.sm },
    actions: { flexDirection: 'row', gap: space.sm },
    empty: { gap: space.lg },
    row: { flexDirection: 'row' },
  });
