import { router, useScrollToTop } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import {
  FlatList,
  Pressable,
  SectionList,
  StyleSheet,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';

import { AppText } from '@/components/app-text';
import type { Slide } from '@/components/box-context';
import { Button } from '@/components/button';
import { Dropdown } from '@/components/dropdown';
import { PinnedEntries } from '@/components/entries';
import { Snap } from '@/components/feel';
import { coveredBy, FullWindow } from '@/components/full-window';
import { GameCard, GameRow } from '@/components/game-card';
import { useGameMenu } from '@/components/game-menu';
import { fitsOnShelf, GameShelf, glowRoom, ShelfHeading } from '@/components/game-shelf';
import { IconButton } from '@/components/icon-button';
import { NowPlaying } from '@/components/now-playing';
import { PauseMark } from '@/components/pause-mark';
import { Screen } from '@/components/screen';
import { ShowsSession } from '@/components/shown-session';
import { StatusTag } from '@/components/status-tag';
import { TabGlyph } from '@/components/tab-box';
import { TourSpot } from '@/components/tour-spot';
import { useStartTour } from '@/components/tour';
import { useCovered, useUndo } from '@/components/undo';
import { appInfo } from '@/config/app-info';
import { mainTabs } from '@/config/main-tabs';
import { playStates, type Game } from '@/domain/game';
import {
  collectionOf,
  describeLibrary,
  filterGames,
  librarySorts,
  nowPlaying,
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
  useNowPicked,
  useOpenSessions,
  usePinned,
  useRunningGame,
} from '@/state/journal-provider';
import { space, useStyles, useTheme, type Theme } from '@/theme';
import { maxContentWidth, useLayout, useScreenInsets } from '@/theme/layout';
import { gapFor, rowGap, shelfFor } from '@/theme/shelf';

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

/** Pinned starts shut, so its name in `closedBoxes` says that it was opened. */
const pinnedShelf = 'library.pinned.open';
/** Now playing, shut to its title bar or taken off the page. Both are in `closedBoxes`. */
const nowShut = 'home.now';
const nowHidden = 'home.now.hidden';

function Welcome() {
  const startTour = useStartTour();
  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: 'center', gap: space.lg }}>
        <PauseMark height={80} />
        <AppText variant="screenTitle">{appInfo.tagline}</AppText>
        <AppText tone="textMuted">
          Start with a game you&apos;re playing, or one you put down ages ago. A title is enough.
        </AppText>
      </View>
      <Button label="Add a game" onPress={addGame} />
      <Button
        label="Show me around"
        kind="quiet"
        accessibilityHint="A short tour with a made-up game. You can stop it at any step."
        onPress={() => void startTour()}
      />
    </Screen>
  );
}

/** The game being played, then every game on a shelf. */
export default function HomeScreen() {
  const { settings } = useJournal();
  const games = useGames();
  const running = useRunningGame();
  const open = useOpenSessions();
  const picked = useNowPicked();
  const pinned = usePinned();
  const view = useLibraryView();
  const sort = useLibrarySort();
  const glow = useCoverGlow();
  const theme = useTheme();
  const collections = useCollections();
  const menu = useGameMenu();
  const closed = useClosedBoxes();
  const insets = useScreenInsets();
  const covered = useCovered();
  const styles = useStyles(makeStyles);
  const { columns, contentWidth, rail, twoPane } = useLayout();
  const { height: windowHeight, fontScale } = useWindowDimensions();
  // Measured once drawn. Until then, a close guess keeps the covers from jumping.
  const [listHeight, setListHeight] = useState<number>();
  const [filter, setFilter] = useState<LibraryFilter>('all');
  /** Now playing fills the page. */
  const [isFull, setIsFull] = useState(false);
  const [slide, setSlide] = useState<Slide>(null);
  const nowPlace = useRef<ViewInstance>(null);
  const offer = useUndo();
  // Tapping the tab again goes back to the top.
  const scroller = useRef<ScrollViewInstance>(null);
  useScrollToTop(scroller);
  if (
    !games ||
    !view ||
    !sort ||
    !open ||
    !closed ||
    !collections ||
    glow === undefined ||
    running === undefined ||
    picked === undefined
  )
    return <View style={styles.fill} />;
  if (games.length === 0) return <Welcome />;

  const collectionId = collectionOf(filter);
  const shown = filter === 'upNext' ? upNext(games) : sortGames(filterGames(games, filter), sort);
  const isShared = ({ title }: Game) => games.filter((game) => game.title === title).length > 1;
  const toggleShelf = (id: string) =>
    void settings.set(
      'closedBoxes',
      (closed.includes(id) ? closed.filter((other) => other !== id) : [...closed, id]).join(),
    );
  const isList = view === 'list';
  const isWhole = filter === 'all';
  const onShelves = !isList && isWhole && sort !== 'title' && shown.length > 0;
  const bottom = insets.bottom + space.md + covered;
  const sides = { paddingLeft: space.lg + insets.left, paddingRight: space.lg + insets.right };
  const grid = shelfFor({
    width: contentWidth,
    // The two choices scroll with the covers and take some of the room.
    height: (listHeight ?? windowHeight - insets.top - (rail ? 80 : 160)) - bottom + covered - glowRoom - 52,
    columns,
    titles: shown.map((game) => game.title),
    fontScale,
    text: theme,
  });
  // Letting the iPhone decide when a row wraps left a gap under it, or a heading one letter wide.
  const isStacked = contentWidth < 300 * fontScale;
  const onShelfWidth = Math.round((twoPane ? 124 : 92) * Math.min(1.5, Math.max(1, fontScale)));
  const seeAll = (count: number, name: string, onPress: () => void) =>
    fitsOnShelf(count, onShelfWidth, contentWidth)
      ? undefined
      : { label: 'See all', about: `See all in ${name}`, onPress };

  const rows = (some: Game[]) =>
    toRows(some, twoPane ? 2 : 1).map((row) => (
      <View key={row[0].id} style={[styles.row, { gap: space.sm }]}>
        {row.map((game) => (
          <GameRow key={game.id} game={game} onMenu={() => menu.open(game)} />
        ))}
      </View>
    ));
  /** A shelf above the play states. */
  const extraShelf = (id: string, isClosed: boolean, heading: ReactNode, content: ReactNode) => (
    <View key={id}>
      <View style={[styles.width, sides]}>{heading}</View>
      <View style={styles.width}>
        <Snap open={!isClosed}>{content}</Snap>
      </View>
    </View>
  );
  const playing = nowPlaying(games, running?.gameId, open, picked);
  /** Reads what is saved first, because Undo can come after something else was shut. */
  const putAway = async (id: string, away: boolean) => {
    const saved = ((await settings.get('closedBoxes')) ?? '').split(',').filter(Boolean);
    await settings.set(
      'closedBoxes',
      [...saved.filter((other) => other !== id), ...(away ? [id] : [])].join(),
    );
  };
  const attempt = (save: () => Promise<unknown>, then?: () => void) =>
    void save().then(then, () => offer("That didn't save", save, 'Try again'));
  const hasNow = isWhole && playing.length > 0;
  const isNowHidden = closed.includes(nowHidden);
  const isNowShut = closed.includes(nowShut);
  const full = isFull && hasNow && !isNowHidden ? 'now' : null;
  const now = (fills: boolean) => (
    <NowPlaying
      key={playing[0].id}
      playing={playing}
      onMenu={menu.open}
      box={{
        isClosed: isNowShut && !fills,
        onOpen: () => attempt(() => putAway(nowShut, false)),
        onClose: () => attempt(() => putAway(nowShut, true)),
        isFull: fills,
        onFull: setIsFull,
        onHide: (title) => {
          setIsFull(false);
          attempt(
            () => putAway(nowHidden, true),
            () =>
              offer(`${title} hidden. The end of the page can bring it back`, () =>
                putAway(nowHidden, false),
              ),
          );
        },
        slide,
        setSlide,
      }}
    />
  );
  const bringBack = hasNow && isNowHidden ? (
    <View style={[styles.width, sides, styles.back]}>
      <Button
        label="Show Now playing"
        kind="quiet"
        onPress={() => attempt(() => putAway(nowHidden, false))}
      />
    </View>
  ) : undefined;
  const queue = upNext(games);
  const isPinnedShut = !closed.includes(pinnedShelf);
  const isQueueShut = closed.includes('library.upNext');
  const hasMore = filter === 'upNext' || filter in pickSources || Boolean(collectionId);
  const more = hasMore && (
    <>
      {filter === 'upNext' && (
        <Button label="Reorder" kind="quiet" small onPress={() => router.push('/up-next')} />
      )}
      {filter in pickSources && (
        <Button
          label="Pick for me"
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
    </>
  );
  // Everything above the shelves. A search for some of the games starts with those games.
  const top = (
    <View>
      {hasNow && !isNowHidden && (
        <View style={[styles.width, sides, styles.now]}>
          <View ref={nowPlace} collapsable={false}>
            {now(false)}
          </View>
          {/* Shut, it has no clock, and the bar at the bottom comes back. */}
          {!isNowShut && <ShowsSession gameId={playing[0].id} />}
        </View>
      )}
      <View style={[styles.width, styles.choices, isStacked && styles.stacked, sides]}>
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
        {twoPane && more}
      </View>
      {!twoPane && more && <View style={[styles.width, styles.choices, sides]}>{more}</View>}
      {isWhole &&
        pinned &&
        pinned.length > 0 &&
        extraShelf(
          'pinned',
          isPinnedShut,
          <ShelfHeading
            mark={<TabGlyph name="pin" color={theme.colors.onBackground} />}
            name="Pinned"
            count={pinned.length}
            things={['thing', 'things']}
            isClosed={isPinnedShut}
            onToggle={() => toggleShelf(pinnedShelf)}
          />,
          <View style={[sides, styles.pinned]}>
            <PinnedEntries entries={pinned} games={games} />
          </View>,
        )}
      {isWhole &&
        queue.length > 0 &&
        extraShelf(
          'upNext',
          isQueueShut,
          <ShelfHeading
            mark={<TabGlyph name="forward" color={theme.colors.onBackground} />}
            name="Up next"
            count={queue.length}
            action={
              queue.length > 1
                ? {
                    label: 'Reorder',
                    about: 'Change the order of Up next',
                    onPress: () => router.push('/up-next'),
                  }
                : undefined
            }
            isClosed={isQueueShut}
            onToggle={() => toggleShelf('library.upNext')}
          />,
          isList ? (
            <View style={[sides, styles.list]}>{rows(queue)}</View>
          ) : (
            <GameShelf
              games={queue}
              coverWidth={onShelfWidth}
              sides={sides}
              isShared={isShared}
              onMenu={menu.open}
            />
          ),
        )}
    </View>
  );

  return (
    <View style={styles.fill}>
      <View style={[styles.fill, { paddingTop: insets.top + space.md }]} {...coveredBy(full)}>
        {/* Outside the list, so the heading can never scroll out of reach. */}
        <View style={[styles.width, styles.header, isStacked && styles.stacked, sides]}>
          <AppText variant="screenTitle" style={styles.headerText}>
            {mainTabs.index}
          </AppText>
          <View style={styles.actions}>
            <Button
              label={isList ? 'Covers' : 'List'}
              accessibilityLabel={isList ? 'Show covers' : 'Show a list without covers'}
              kind="quiet"
              small
              onPress={() => settings.set('libraryView', isList ? 'covers' : 'list')}
            />
            <IconButton icon="search" label="Search your journal" onPress={() => router.push('/search')} />
            <TourSpot step="library">
              <Button label="+ Game" accessibilityLabel="Add a game" kind="quiet" small onPress={addGame} />
            </TourSpot>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens Your numbers"
          onPress={() => router.push('/numbers')}
          style={({ pressed }) => [styles.width, styles.stats, sides, pressed && styles.pressed]}>
          <AppText variant="small" numberOfLines={1} style={styles.statsText}>
            {describeLibrary(games, twoPane ? 4 : 3)}
          </AppText>
          <AppText variant="small" tone="link">
            &gt;
          </AppText>
        </Pressable>
        {menu.failed && (
          <AppText tone="danger" style={sides}>
            That didn&apos;t save. Try again.
          </AppText>
        )}
        {onShelves ? (
          <SectionList
            ref={(list) => {
              scroller.current = (list?.getScrollResponder() ?? null) as ScrollViewInstance | null;
            }}
            ListHeaderComponent={top}
            ListFooterComponent={bringBack}
            scrollEnabled={slide !== 'moving'}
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
                    mark={<StatusTag state={state} />}
                    name={playStates[state]}
                    count={onShelf.length}
                    isClosed={closed.includes(`library.${state}`)}
                    onToggle={() => toggleShelf(`library.${state}`)}
                    action={seeAll(onShelf.length, playStates[state], () => setFilter(state))}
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
            ListHeaderComponent={top}
            ListFooterComponent={bringBack}
            scrollEnabled={slide !== 'moving'}
            contentContainerStyle={[isList ? styles.list : styles.rows, { paddingBottom: bottom }]}
            // Rows are built here because FlatList can't change numColumns while open,
            // and unfolding the phone does exactly that.
            data={toRows(shown, isList ? (twoPane ? 2 : 1) : grid.columns)}
            keyExtractor={(row) => row[0].id}
            renderItem={({ item: row }) => (
              <View style={[styles.width, sides]}>
                {isList ? (
                  rows(row)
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
                )}
              </View>
            )}
            ListEmptyComponent={
              <AppText tone="textMuted" style={sides}>
                Nothing here right now.
              </AppText>
            }
          />
        )}
      </View>
      <FullWindow full={full} viewOf={() => nowPlace.current}>
        {() => playing.length > 0 && now(true)}
      </FullWindow>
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
      alignItems: 'center',
      gap: space.sm,
      paddingBottom: space.xs,
    },
    stacked: { flexDirection: 'column', alignItems: 'stretch' },
    stats: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space.sm,
    },
    statsText: { flexShrink: 1 },
    now: { paddingBottom: space.md },
    back: { paddingTop: space.md },
    pinned: { paddingBottom: space.md },
    choices: { flexDirection: 'row', gap: space.sm, paddingBottom: space.sm },
    // Headings stay on top while their shelf scrolls away under them.
    cover: { backgroundColor: colors.background },
    headerText: { flexGrow: 1, flexShrink: 1 },
    rows: { gap: rowGap },
    list: { gap: space.sm, paddingBottom: space.sm },
    actions: { flexDirection: 'row', gap: space.sm },
    row: { flexDirection: 'row' },
    pressed: { opacity: 0.6 },
  });
