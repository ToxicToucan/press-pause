import { router, useNavigation, useScrollToTop } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  FlatList,
  Pressable,
  SectionList,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BoardFront } from '@/components/bookcase/board';
import { useConsolePlay } from '@/components/bookcase/console-play';
import { CurrentGame, currentName, MiniConsole } from '@/components/bookcase/current-game';
import { BookcaseNames, TurnPicked } from '@/components/bookcase/names';
import { SignHeading } from '@/components/bookcase/sign-heading';
import type { StandHandle } from '@/components/bookcase/stand';
import type { Slide } from '@/components/page/box-context';
import { Button } from '@/components/ui/button';
import { useFilterMark } from '@/components/library/collection-mark';
import { coverHeight, coverWidth } from '@/components/pictures/cover-scenes';
import { Dropdown } from '@/components/ui/dropdown';
import { PinnedEntries } from '@/components/journal/entries';
import { Snap } from '@/components/touch/feel';
import { coveredBy, FullWindow } from '@/components/page/full-window';
import { GameBookshelf } from '@/components/library/game-bookshelf';
import { GameCard, GameRow } from '@/components/library/game-card';
import { DropArea, GameDragArea, GameSpot, useDragging, useGameDragger } from '@/components/library/drag/drag-area';
import { where, type GameDrop, type ManyDrop, type ShelfId } from '@/components/library/drag/game-dragger';
import { useGameMenu } from '@/components/library/game-menu';
import { fitsOnShelf, GameShelf, glowRoom, ShelfHeading } from '@/components/library/game-shelf';
import { IntoSight } from '@/components/page/into-sight';
import { IconButton } from '@/components/ui/icon-button';
import { openNotepad } from '@/components/notepad/opened';
import { NowPlaying, usePickNow } from '@/components/session/now-playing';
import { PauseMark } from '@/components/session/pause-mark';
import { rectOf } from '@/components/ui/rect';
import { Screen } from '@/components/page/screen';
import { Choosing, Selecting, usePicking, type Chosen } from '@/components/library/selecting';
import { ShowsSession } from '@/components/session/shown-session';
import { useStatusChange } from '@/components/library/status-menu';
import { StatusTag } from '@/components/library/status-tag';
import { useSteadyScroll } from '@/components/page/steady-scroll';
import { useStripBack } from '@/components/tabs/strip-back';
import { TabGlyph } from '@/components/tabs/tab-box';
import { TourSpot } from '@/components/tour/tour-spot';
import { useStartTour } from '@/components/tour/tour';
import { useCovered, useUndo } from '@/components/ui/undo';
import { useUpClose } from '@/components/library/up-close';
import { YearOnHome } from '@/components/library/year-on-home';
import { appInfo } from '@/config/app-info';
import { mainTabs } from '@/config/main-tabs';
import { nextPose } from '@/domain/shelves/bookcase';
import { placeId, placeIds, type DropSpot } from '@/domain/basics/boxes';
import { playStates, type Game } from '@/domain/games/game';
import {
  collectionOf,
  describeLibrary,
  filterGames,
  librarySorts,
  nowPlaying,
  shelfOrder,
  sortGames,
  toShelves,
  upNext,
  usefulFilters,
  type LibraryFilter,
  type LibrarySort,
  type NowPicked,
} from '@/domain/games/library';
import type { Pose } from '@/domain/shelves/shelf';
import { anyGame, candidates, pickSources } from '@/domain/games/pick';
import { countGames } from '@/domain/games/year';
import { useClosedBoxes, useSetClosed } from '@/state/closed-boxes';
import { useJournal } from '@/state/journal-context';
import { useCoverGlow, useLibraryView, useNowPicked, useShelfStyle } from '@/state/preferences';
import { useCollections, useOpenSessions, usePinned, useRunningGame, useShelvedGames } from '@/state/records';
import { buzz } from '@/state/feel';
import { look } from '@/state/one-at-a-time';
import { useReadyPhotos } from '@/state/pictures/photos';
import { useShelfPoses } from '@/state/shelf-poses';
import { play } from '@/state/sounds';
import type { TakeBack } from '@/storage/many';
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
/** Between covers while several are being picked. */
const pickGap = 16;
/** Taps on the button that turns selected games count as one turn when they follow each other this soon. */
const turnsTogetherMs = 4000;
const clock = () => Date.now();
/** The shelves that hold games, and remember how each one stands. */
type Shelf = Exclude<ShelfId, 'stand'>;
type Tail<List extends unknown[]> = List extends [unknown, ...infer Rest] ? Rest : never;
/** Covers that are in sight when a shelf opens, on an open iPhone Duo too. */
const seenFirst = 8;
/** Holding does nothing then. */
const notHeld = { onMenu: () => undefined, onHold: () => undefined, moves: [] };
/** Now playing, shut to its title bar or taken off the page. Both are in `closedBoxes`. */
const nowShut = 'home.now';
const nowHidden = 'home.now.hidden';

type TabNavigation = {
  addListener: (name: 'tabPress', then: (event: { preventDefault: () => void }) => void) => () => void;
};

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
  const { settings, games: journal, collections: lists, many } = useJournal();
  const { games, sort, order } = useShelvedGames() ?? {};
  const running = useRunningGame();
  const open = useOpenSessions();
  const picked = useNowPicked();
  const pinned = usePinned();
  const view = useLibraryView();
  const changeStatus = useStatusChange();
  const glow = useCoverGlow();
  const theme = useTheme();
  const collections = useCollections();
  const markFor = useFilterMark();
  const closed = useClosedBoxes();
  const putAway = useSetClosed();
  const insets = useScreenInsets();
  const covered = useCovered();
  const styles = useStyles(makeStyles);
  const { columns, contentWidth, rail, twoPane } = useLayout();
  const { width: windowWidth, height: windowHeight, fontScale } = useWindowDimensions();
  // Measured once drawn. Until then, a close guess keeps the covers from jumping.
  const [listHeight, setListHeight] = useState<number>();
  const [filter, setFilter] = useState<LibraryFilter>('all');
  /** How far down each bookcase was when it was left, and how far along its shelves were. */
  const [left] = useState(() => new Map<LibraryFilter, number>());
  const [along] = useState(() => new Map<string, number>());
  /** Where the one that was just opened has to be. */
  const goTo = useRef(0);
  /** The games that were turned together last, and how they stood before. */
  const turnedLast = useRef<{
    key: string;
    at: number;
    before: { shelf: Shelf; ids: string[]; pose: Pose }[];
  } | null>(null);
  /** Now playing fills the page. */
  const [isFull, setIsFull] = useState(false);
  const [slide, setSlide] = useState<Slide>(null);
  const nowPlace = useRef<ViewInstance>(null);
  const offer = useUndo();
  const shelfStyle = useShelfStyle();
  const poses = useShelfPoses((again) => offer("That didn't save", async () => again(), 'Try again'));
  // Tapping the tab again goes back to the top.
  const scroller = useRef<ScrollViewInstance>(null);
  useScrollToTop(scroller);
  const scrolled = useSteadyScroll('y');
  /** Of everything above the shelves. */
  const topHeight = useRef(0);
  const listStart = useRef<ViewInstance>(null);
  const listEnd = useRef<ViewInstance>(null);
  const heldRow = useRef<ViewInstance>(null);
  const shown =
    !games || !sort || !order
      ? []
      : filter === 'upNext'
        ? upNext(games)
        : sortGames(filterGames(games, filter), sort, order);
  const picking = usePicking(games, shown, collections);
  /** Held and let go. It loses that with a tap on anything else. */
  const [chosen, choose] = useState<Chosen | null>(null);
  const choosing = { chosen, choose };
  /** Where a touch on the page began, unless that was on a game. */
  const besideGames = useRef<{ x: number; y: number } | null>(null);
  /** The game that was held to start picking. Its shelf turns into rows, so the page has to find it again. */
  const [heldId, setHeldId] = useState<string | null>(null);
  const menu = useGameMenu({
    onSelect: (id) => {
      picking.start(id);
      choose(null);
      setHeldId(id);
      // It may have been picked from the back of its box.
      upClose.putBack();
    },
  });
  useReadyPhotos(
    shelfOrder
      .filter((state) => closed?.includes(`library.${state}`))
      .flatMap((state) => shown.filter(({ playState }) => playState === state).slice(0, seenFirst))
      .flatMap(({ cover, spine }) => [cover, spine]),
  );
  const dragger = useGameDragger();
  const { isHeld, isMoving } = useDragging(dragger);
  const heldGame = useSyncExternalStore(dragger.subscribe, () => {
    const { held, isMoving: moves, isLanding } = dragger.get();
    return moves && !isLanding && held?.box && held.all.length === 1 ? held.game : null;
  });
  const bookWidth = twoPane ? 112 : 90;
  const isBookcase = view !== 'list' && shelfStyle?.look !== 'simple';
  /** The bookcase with every game has the stand of the current one, unless the player hid it. */
  const standsHere = isBookcase && filter === 'all' && sort !== 'title' && !closed?.includes(nowHidden);
  const stand = useRef<StandHandle>(null);
  const pickNow = usePickNow();
  const [wanted, setWanted] = useState<NowPicked | null>(null);
  const onStand = games && open && nowPlaying(games, running?.gameId, open, wanted && !(picked && picked.at > wanted.at) ? wanted : picked, true)[0];
  const consolePlay = useConsolePlay({
    stand,
    onStand: onStand ?? null,
    isReady: !isHeld && standsHere,
    width: bookWidth,
    pageRect: dragger.pageRect,
    boxRect: (id) => dragger.placeOf('stand', id),
    hold: (id, isOut) => dragger.hold('stand', id, isOut),
    bringUp: () => {
      const y = scrolled.current;
      if (y < 24) return null;
      const before = topHeight.current;
      scroller.current?.scrollTo({ y: 0, animated: false });
      // The stand is taller with some games than with others, and the shelves have to be where they were.
      return () => scroller.current?.scrollTo({ y: Math.max(0, y + topHeight.current - before), animated: true });
    },
    top: insets.top,
  });
  /** Puts it on the stand right away, and plays it. Its play state stays as it is. */
  const playIt = (game: Game, ...how: Tail<Parameters<typeof consolePlay.play>>) => {
    if (consolePlay.isBusy) return;
    if (onStand?.id !== game.id) {
      setWanted({ id: game.id, at: new Date().toISOString() });
      void pickNow(game.id);
    }
    if (closed?.includes(nowShut)) void putAway(nowShut, false);
    consolePlay.play(game, ...how);
  };
  const upClose = useUpClose({
    dragger,
    games: games?.filter(({ archivedAt }) => !archivedAt),
    width: bookWidth,
    poseOn: (shelf, id) => (shelf === 'stand' || !poses ? 'cover' : poses.of(shelf)(id)),
    rowOn: (shelf) =>
      shelf === 'upNext' ? upNext(games ?? []) : shown.filter(({ playState }) => playState === shelf),
    onMenu: menu.open,
    onConsole: standsHere ? playIt : undefined,
  });
  const visit = (next: LibraryFilter) => {
    left.set(filter, scrolled.current);
    goTo.current = left.get(next) ?? 0;
    scrolled.restart();
    choose(null);
    setFilter(next);
  };
  // Back in the strip leaves another bookcase, and puts a box back first.
  useStripBack(() => visit('all'), filter !== 'all');
  useStripBack(upClose.close, upClose.canClose);
  // With a box up close, the tab puts that back, and the shelves stay where they are.
  const isUpClose = upClose.isOpen;
  const closeBox = useEffectEvent(upClose.close);
  const navigation = useNavigation<TabNavigation>();
  useEffect(() => {
    if (!isUpClose) return;
    return navigation.addListener('tabPress', (event) => {
      event.preventDefault();
      closeBox();
    });
  }, [navigation, isUpClose]);
  if (
    !games ||
    !view ||
    !sort ||
    !order ||
    !open ||
    !closed ||
    !collections ||
    !shelfStyle ||
    !poses ||
    glow === undefined ||
    running === undefined ||
    picked === undefined
  )
    return <View style={styles.fill} />;
  if (games.length === 0) return <Welcome />;

  const collectionId = collectionOf(filter);
  const isShared = ({ title }: Game) => games.filter((game) => game.title === title).length > 1;
  const isList = view === 'list';
  const pickColumns = Math.max(
    2,
    Math.floor((contentWidth + pickGap) / (100 * Math.max(1, fontScale) + pickGap)),
  );
  const pickWidth = (contentWidth - pickGap * (pickColumns - 1)) / pickColumns;
  const isWhole = filter === 'all';
  const hasBookcase = isWhole || filter === 'favorites' || Boolean(collectionId);
  const isPicking = picking.isOn;
  const onShelves =
    !isList &&
    (isWhole || (hasBookcase && shelfStyle.look !== 'simple')) &&
    sort !== 'title' &&
    shown.length > 0;
  const bookcases = [
    { id: 'all' as LibraryFilter, name: 'All games' },
    ...(filterGames(games, 'favorites').length > 0
      ? [{ id: 'favorites' as LibraryFilter, name: 'Favorites' }]
      : []),
    ...collections.map(({ id, name, emoji }) => ({
      id: `in:${id}` as LibraryFilter,
      name,
      emoji,
    })),
  ];
  const bottom = insets.bottom + space.md + covered;
  const sides = {
    paddingLeft: space.lg + insets.left,
    paddingRight: space.lg + insets.right,
  };
  const grid = shelfFor({
    width: contentWidth,
    // The two choices scroll with the covers and take some of the room.
    height: (listHeight ?? windowHeight - insets.top - (rail ? 80 : 160)) - bottom + covered - glowRoom - 52,
    columns,
    titles: shown.map((game) => game.title),
    fontScale,
    text: theme,
  });
  const perRow = isList ? (twoPane ? 2 : 1) : grid.columns;
  // Letting the iPhone decide when a row wraps left a gap under it, or a heading one letter wide.
  const isStacked = contentWidth < 300 * fontScale;
  const onShelfWidth = Math.round((twoPane ? 124 : 92) * Math.min(1.5, Math.max(1, fontScale)));
  const seeAll = (count: number, name: string, onPress: () => void) =>
    fitsOnShelf(count, onShelfWidth, contentWidth)
      ? undefined
      : { label: 'See all', about: `See all in ${name}`, onPress };

  const rows = (some: Game[], shelf: ShelfId, among: Game[]) =>
    toRows(some, twoPane ? 2 : 1).map((row) => (
      <View key={row[0].id} style={[styles.row, { gap: space.sm }]}>
        {row.map((game) => (
          <GameSpot key={game.id} game={game} shelf={shelf} among={among} style={styles.fillRow}>
            {(hold, moves) => (
              <GameRow game={game} onMenu={() => menu.open(game)} onHold={hold} moves={moves} />
            )}
          </GameSpot>
        ))}
      </View>
    ));
  /** Turns several with one Undo, which puts each back as it stood before the first of a few quick taps. */
  const turnTogether = (groups: { shelf: Shelf; ids: string[] }[], to: Pose) => {
    const now = clock();
    const key = groups.map(({ shelf, ids }) => `${shelf}:${ids.join()}`).join(';');
    const goesOn = turnedLast.current?.key === key && now - turnedLast.current.at < turnsTogetherMs;
    const before = goesOn
      ? turnedLast.current!.before
      : groups.flatMap(({ shelf, ids }) =>
          (['cover', 'spine', 'lying'] as const).map((pose) => ({
            shelf,
            pose,
            ids: ids.filter((id) => poses.of(shelf)(id) === pose),
          })),
        );
    turnedLast.current = { key, at: now, before };
    for (const { shelf, ids } of groups) poses.stand(shelf, ids, to);
    offer(`Turned ${countGames(groups.flatMap(({ ids }) => ids).length)}`, async () => {
      turnedLast.current = null;
      for (const { shelf, ids, pose } of before) if (ids.length > 0) poses.stand(shelf, ids, pose);
    });
  };
  const inBookcase = (id: Shelf, some: Game[], name: string) => {
    const poseOf = poses.of(id);
    return {
      shelf: (
        <GameBookshelf
          id={id}
          games={some}
          coverWidth={bookWidth}
          sides={sides}
          divided={shelfStyle.hasSections}
          hasNames={shelfStyle.hasNames}
          poseOf={poseOf}
          copyOf={hasStand ? onStand?.id : undefined}
          isApart={poses.apartOn(id)}
          onTurn={(ids, to) => poses.turn(id, ids, to)}
          onTap={upClose.tap}
          onMenu={menu.open}
          along={along}
          alongKey={`${filter}/${id}`}
          onSeeAll={
            // In a collection it would show games that aren't in it.
            id === 'upNext' || !isWhole
              ? undefined
              : { label: 'See all', about: `See all in ${name}`, onPress: () => visit(id) }
          }
        />
      ),
      poses: some.map((game) => poseOf(game.id)),
      onTurn: (to: Pose) =>
        poses.turn(
          id,
          some.map((game) => game.id),
          to,
        ),
    };
  };
  /** A shelf above the play states. */
  const extraShelf = (id: 'pinned' | 'upNext', isClosed: boolean, heading: ReactNode, content: ReactNode) => {
    const head = <View style={[styles.width, sides]}>{heading}</View>;
    const row = (
      <View style={styles.width}>
        <Snap open={!isClosed}>{content}</Snap>
      </View>
    );
    return (
      <View key={id}>
        {id === 'pinned' ? (
          <>
            {head}
            {row}
          </>
        ) : (
          <>
            <DropArea shelf={id} part="head">
              {head}
            </DropArea>
            <DropArea shelf={id} part="row">
              {row}
            </DropArea>
          </>
        )}
      </View>
    );
  };
  const playing = nowPlaying(games, running?.gameId, open, picked);
  const attempt = (save: () => Promise<unknown>, then?: () => void) =>
    void save().then(then, () => offer("That didn't save", save, 'Try again'));
  const toggleShelf = (id: string) => {
    const isIn = !closed.includes(id);
    play(isIn ? 'shut' : 'open');
    attempt(() => putAway(id, isIn));
  };
  // Only the shelves stay while games are being picked, so every game is there once. In the bookcase
  // everything stays where it is, because they can be dragged there.
  const isFront = isWhole && (!isPicking || (isBookcase && onShelves));
  // Pausing doesn't end a session, so the name stays until I'm done.
  const isOn = playing.some(({ id }, at) => at === 0 && (id === running?.gameId || open.includes(id)));
  const nowName = isOn ? 'Now playing' : 'Continue playing';
  const hasNow = isFront && playing.length > 0;
  const isNowHidden = closed.includes(nowHidden);
  const hasStand = standsHere && isFront && onShelves;
  const isNowShut = closed.includes(nowShut);
  const full = isFull && hasNow && !hasStand && !isNowHidden ? 'now' : null;
  const shutNow = (isIn: boolean) => {
    play(isIn ? 'shut' : 'open');
    attempt(() => putAway(nowShut, isIn));
  };
  const now = (fills: boolean) => (
    <NowPlaying
      key={playing[0].id}
      playing={playing}
      name={nowName}
      onMenu={menu.open}
      box={{
        isClosed: isNowShut && !fills,
        onOpen: () => shutNow(false),
        onClose: () => shutNow(true),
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
  const bringBack =
    (hasNow || (isFront && isBookcase && onShelves)) && isNowHidden ? (
      <View style={[styles.width, sides, styles.back]}>
        <Button
          label={`Show ${isBookcase ? currentName : nowName}`}
          kind="quiet"
          onPress={() => attempt(() => putAway(nowHidden, false))}
        />
      </View>
    ) : undefined;
  const shelves = toShelves(shown);
  /** Shelves without games come after the others while one is dragged, so nothing above it moves. */
  const empty = onShelves && isMoving && (
    <View style={styles.drops}>
      {shelfOrder
        .filter((state) => !shelves.some((shelf) => shelf.state === state))
        .map((state) => (
          <DropArea key={state} shelf={state} part="head">
            {isBookcase ? (
              <View style={styles.width}>
                <SignHeading
                  mark={<StatusTag state={state} />}
                  name={playStates[state]}
                  count={0}
                  sides={sides}
                  isClosed
                />
                <BoardFront />
              </View>
            ) : (
              <View style={[styles.width, sides]}>
                <ShelfHeading mark={<StatusTag state={state} />} name={playStates[state]} count={0} />
              </View>
            )}
          </DropArea>
        ))}
    </View>
  );
  /** About how far down the held game is once the shelves are rows. Null when its shelf is shut. */
  const guessHeld = () => {
    const isHeldOne = ({ id }: Game) => id === heldId;
    const caption = 60 * fontScale;
    const drawn = coverHeight / coverWidth;
    if (!onShelves) {
      const row = Math.floor(shown.findIndex(isHeldOne) / perRow);
      return row < 0 ? null : row * (isList ? 72 * fontScale : grid.coverWidth * drawn + caption);
    }
    let above = 0;
    for (const { state, games: some } of shelves) {
      const here = some.findIndex(isHeldOne);
      const isShut = closed.includes(`library.${state}`);
      if (here >= 0) {
        return isShut ? null : (above + Math.floor(here / pickColumns)) * (pickWidth * drawn + caption);
      }
      if (!isShut) above += Math.ceil(some.length / pickColumns);
    }
    return null;
  };
  const refFor = (row: Game[]) => (row.some(({ id }) => id === heldId) ? heldRow : undefined);
  const queue = upNext(games);
  /** Where a game is when they aren't on shelves. */
  const flat: ShelfId = filter === 'upNext' ? 'upNext' : 'all';
  const onScroll = ({ nativeEvent }: { nativeEvent: NativeScrollEvent }) => {
    scrolled.seen(nativeEvent);
    look();
  };
  const reorder = (id: string, spot: DropSpot) => {
    const before = sortGames(filterGames(games, 'all'), sort, order).map((game) => game.id);
    const next = placeId(before, id, spot);
    return { next, isSame: next.join() === before.join() };
  };
  // Screens hear only of the last save, or the shelves would show what is halfway in between.
  const saveOrder = async (ids: string[], next: LibrarySort, isLast: boolean) => {
    if (next !== sort) await settings.setQuietly('librarySort', next);
    await settings[isLast ? 'set' : 'setQuietly']('libraryOrder', ids.join());
  };
  const undoOrder = async (isLast = true) => {
    await settings.setQuietly('librarySort', sort);
    await settings[isLast ? 'set' : 'setQuietly']('libraryOrder', order.join());
  };
  /** Lays a game beside a stack, or on it again. Gives how to take that back, or null when it lies so already. */
  const lay = (shelf: ShelfId, id: string, isApart = false) => {
    if (!isBookcase || shelf === 'all' || shelf === 'stand' || poses.apartOn(shelf)(id) === isApart) return null;
    poses.setApart(shelf, id, isApart);
    return async () => poses.setApart(shelf, id, !isApart);
  };
  /** On the stand or on the little console, a game is being played from then on. */
  const dropOnStand = (game: Game) => {
    playIt(game);
    if (game.playState !== 'playing') attempt(async () => void (await changeStatus(game, 'playing')));
  };
  const drop = ({ game, from, to, spot, apart, pose: turnedTo }: GameDrop) => {
    const { id, title } = game;
    if (to === 'stand') {
      if (!isWhole) {
        left.delete('all');
        visit('all');
      }
      return dropOnStand(game);
    }
    if (from === 'stand') {
      // Off the stand, so another one that is being played gets there.
      setWanted(null);
      if (picked?.id === id) attempt(() => settings.set('nowPicked', ''));
      if (to === game.playState) return;
    }
    if (isBookcase && to !== 'all' && from !== 'all' && (to !== from || turnedTo)) {
      // It stands on the new shelf the way it was carried there.
      const pose = turnedTo ?? (from === 'stand' ? poses.of(game.playState)(id) : poses.of(from)(id));
      if (pose !== poses.of(to)(id)) poses.stand(to, [id], pose);
    }
    const raise = lay(to, id, apart);
    const undoLay = async () => void (await raise?.());
    if (to === 'upNext') {
      const line = queue.map((one) => one.id);
      const next = spot ? placeId(line, id, spot) : [...line.filter((one) => one !== id), id];
      if (next.join() === line.join()) {
        if (raise) offer(`Moved ${title}`, raise);
        return;
      }
      attempt(
        () => journal.saveQueue(next),
        () =>
          offer(line.includes(id) ? `Moved ${title}` : `Added ${title} to Up next`, async () => {
            await undoLay();
            await journal.saveQueue(line);
          }),
      );
      return;
    }
    const move = spot && reorder(id, spot);
    if (to === from) {
      if (!move || move.isSame) {
        if (raise) offer(`Moved ${title}`, raise);
        return;
      }
      attempt(
        () => saveOrder(move.next, 'custom', true),
        () =>
          offer(sort === 'custom' ? `Moved ${title}` : `Moved ${title}. Sort is Custom now`, async () => {
            await undoLay();
            await undoOrder();
          }),
      );
      return;
    }
    if (to === 'all') return;
    attempt(async () => {
      if (move) await saveOrder(move.next, 'custom', false);
      // It stays where it was put, so the games aren't sorted by themselves any more.
      const words = sort === 'custom' ? undefined : 'Sort is Custom now';
      await changeStatus(game, to, move ? { words, undo: () => undoOrder(false) } : undefined);
    });
  };
  /** The selected games that were dragged together. They stand side by side, and one Undo takes all of it back. */
  const dropMany = ({ games: some, to, spot }: ManyDrop) => {
    const ids = some.map(({ id }) => id);
    const count = countGames(some.length);
    if (to === 'all' || to === 'stand') return;
    for (const { id, playState, queuePosition } of some) {
      // They stand on the new shelf the way they did on the old one.
      const pose = poses.of(to !== 'upNext' && queuePosition !== null && playState === to ? 'upNext' : playState)(id);
      const isNew = to === 'upNext' ? queuePosition === null : playState !== to;
      if (isNew && pose !== poses.of(to)(id)) poses.stand(to, [id], pose);
      lay(to, id);
    }
    picking.clear();
    if (to === 'upNext') {
      const line = queue.map(({ id }) => id);
      const next = spot ? placeIds(line, ids, spot) : [...line.filter((id) => !ids.includes(id)), ...ids];
      const isIn = ids.every((id) => line.includes(id));
      attempt(
        () => journal.saveQueue(next),
        () => offer(isIn ? `Moved ${count}` : `Added ${count} to Up next`, () => journal.saveQueue(line)),
      );
      return;
    }
    const before = sortGames(filterGames(games, 'all'), sort, order).map(({ id }) => id);
    const next = spot && placeIds(before, ids, spot);
    const changes = some.some(({ playState }) => playState !== to);
    attempt(async () => {
      if (next) await saveOrder(next, 'custom', !changes);
      const takeBack = changes ? await many.change(ids, { playState: to }) : null;
      const words = changes ? `${count}: ${playStates[to]}` : `Moved ${count}`;
      offer(next && sort !== 'custom' ? `${words}. Sort is Custom now` : words, async () => {
        if (next) await undoOrder(!takeBack);
        await takeBack?.();
      });
    });
  };
  const takeOut = ({ id, title }: Game) => {
    const line = queue.map((one) => one.id);
    attempt(
      () => journal.setQueued(id, false),
      () => offer(`Took ${title} out of Up next`, () => journal.saveQueue(line)),
    );
  };
  /** In a bookcase of some games the bin only takes one out of it, never out of the journal. */
  const leaveBookcase = ({ id, title }: Game) => {
    const put = (isIn: boolean) =>
      collectionId ? lists.toggle(collectionId, id, isIn) : journal.setStatus(id, { favorite: isIn });
    const name = collections.find((one) => one.id === collectionId)?.name;
    attempt(
      () => put(false),
      () => offer(`Took ${title} out of ${name ?? 'Favorites'}`, () => put(true)),
    );
  };
  const remove = ({ id, title }: Game) =>
    attempt(
      () => journal.remove(id),
      () => offer(`Deleted ${title}`, () => journal.restore(id)),
    );
  /** The same for the selected ones. */
  const manyToBin = (some: Game[], from: ShelfId) => {
    const ids = some.map(({ id }) => id);
    const count = countGames(some.length);
    const throwIn = (work: () => Promise<TakeBack>, words: string) => () => {
      picking.clear();
      attempt(async () => offer(words, await work()));
    };
    if (from === 'upNext')
      return {
        label: 'Take out',
        onDrop: throwIn(() => many.change(ids, { queued: false }), `Took ${count} out of Up next`),
      };
    if (isWhole)
      return { label: 'Delete', onDrop: throwIn(() => many.change(ids, { deleted: true }), `Deleted ${count}`) };
    const name = collections.find((one) => one.id === collectionId)?.name ?? 'Favorites';
    return {
      label: 'Take out',
      onDrop: throwIn(
        () =>
          collectionId
            ? many.collect(ids, new Map([[collectionId, false]]))
            : many.change(ids, { favorite: false }),
        `Took ${count} out of ${name}`,
      ),
    };
  };
  const host = {
    onDrop: drop,
    onDropMany: dropMany,
    onMissed: (missed: GameDrop) => {
      const { to } = missed;
      if (to === 'all') return;
      const where = to === 'stand' ? 'to play it' : `to move it to ${to === 'upNext' ? 'Up next' : playStates[to]}`;
      offer(`Back in its place. Hold it a moment ${where}`, async () => drop(missed), to === 'stand' ? 'Play' : 'Move it');
    },
    manyToBin,
    nameFor: (some: Game[], id: string) => {
      const name = bookcases.find((one) => one.id === id)?.name;
      if (id === 'all' || id === filter || !name) return null;
      const inside = new Set(filterGames(games, id as LibraryFilter).map((game) => game.id));
      return { label: name, isIn: some.every((game) => inside.has(game.id)) };
    },
    onNamed: (some: Game[], id: string) => {
      const name = bookcases.find((one) => one.id === id)?.name ?? '';
      const list = collectionOf(id as LibraryFilter);
      const ids = some.map((game) => game.id);
      const words = some.length === 1 ? some[0].title : countGames(some.length);
      if (isPicking) picking.clear();
      attempt(async () =>
        offer(
          `Added ${words} to ${name}`,
          await (list ? many.collect(ids, new Map([[list, true]])) : many.change(ids, { favorite: true })),
        ),
      );
    },
    still: (on: boolean) => scroller.current?.setNativeProps?.({ scrollEnabled: !on }),
    onStay: menu.open,
    canPlace: (from: ShelfId, to: ShelfId) =>
      to === 'upNext' || to === from || (to !== 'all' && sort === 'custom'),
    scrollBy: (distance: number) =>
      scroller.current?.scrollTo({ y: scrolled.by(distance), animated: false }),
    isThere: ({ id }: Game, shelf: ShelfId) =>
      shelf === 'stand'
        ? onStand?.id === id
        : shelf === 'upNext'
        ? queue.some((game) => game.id === id)
        : shown.some((game) => game.id === id && game.playState === shelf),
    top: () => rectOf(listStart.current)?.y ?? null,
    // In Up next it only leaves the line, as with the X on that page.
    toBin: (game: Game, from: ShelfId) =>
      from === 'upNext'
        ? { label: 'Take out', onDrop: () => takeOut(game) }
        : from !== 'all' && !isWhole
          ? { label: 'Take out', onDrop: () => leaveBookcase(game) }
          : { label: 'Delete', onDrop: () => remove(game) },
  };
  const isChosen = (id: string) => (isPicking ? picking.context?.ids.has(id) : chosen?.id === id);
  const pickedPerShelf = [...(isPicking ? [] : [{ state: 'upNext' as const, games: queue }]), ...shelves].flatMap(
    ({ state, games: row }) => {
      const ids = row.map(({ id }) => id).filter(isChosen);
      return ids.length > 0 && (isPicking || chosen?.shelf === state) ? [{ state, ids }] : [];
    },
  );
  /** Turns the selected games where they stand, so that all of them end up the same way. */
  const turnPicked = isPicking && isBookcase && onShelves && poses && pickedPerShelf.length > 0 && (
    <TurnPicked
      count={pickedPerShelf.flatMap(({ ids }) => ids).length}
      onPress={() => {
        const next = nextPose(pickedPerShelf.flatMap(({ state, ids }) => ids.map(poses.of(state))));
        buzz('pick');
        play('turn');
        turnTogether(pickedPerShelf.map(({ state, ids }) => ({ shelf: state, ids })), next);
      }}
    />
  );
  const isPinnedShut = !closed.includes(pinnedShelf);
  const isQueueShut = closed.includes('library.upNext');
  const hasMore = filter === 'upNext' || filter in pickSources || Boolean(collectionId);
  const more = hasMore && !isPicking && (
    <>
      {filter === 'upNext' && (
        <Button label="Reorder" kind="quiet" small onPress={() => router.push('/up-next')} />
      )}
      {filter in pickSources && (
        <Button
          label="What should I play?"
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
          onPress={() =>
            router.push({
              pathname: '/collection',
              params: { id: collectionId },
            })
          }
        />
      )}
    </>
  );
  /** Under the games being played, never above them. Without that shelf it ends what is above the others. */
  const year = isFront && (
    <View style={[styles.width, sides]}>
      <YearOnHome />
    </View>
  );
  const isYearOnShelf = onShelves && !isBookcase && shelves.some(({ state }) => state === 'playing');
  const queueShelf = () => {
    const { shelf, poses: stand, onTurn } = inBookcase('upNext', queue, 'Up next');
    return (
      <View style={styles.width}>
        <BoardFront height={18} />
        <DropArea shelf="upNext" part="head" isPlain={!isQueueShut}>
          <SignHeading
            mark={<StatusTag state="upNext" />}
            name="Up next"
            count={queue.length}
            sides={sides}
            isClosed={isQueueShut}
            onToggle={() => toggleShelf('library.upNext')}
            poses={stand}
            onTurn={isPicking ? undefined : onTurn}
            action={
              queue.length > 1
                ? {
                    label: 'Reorder',
                    about: 'Change the order of Up next',
                    onPress: () => router.push('/up-next'),
                  }
                : undefined
            }
          />
        </DropArea>
        <DropArea shelf="upNext" part="row" isPlain>
          <Snap open={!isQueueShut}>{shelf}</Snap>
          {isQueueShut && <BoardFront />}
        </DropArea>
        <View style={styles.underQueue} />
      </View>
    );
  };
  // Everything above the shelves. A search for some of the games starts with those games.
  const top = (
    <View onLayout={({ nativeEvent }) => (topHeight.current = nativeEvent.layout.height)}>
      {hasStand && (
        <View style={[styles.width, styles.now]}>
          <CurrentGame
            ref={stand}
            playing={onStand ? [onStand, ...playing.filter(({ id }) => id !== onStand.id)] : []}
            coverWidth={bookWidth}
            width={Math.min(maxContentWidth, windowWidth)}
            sides={sides}
            isClosed={isNowShut}
            onToggle={() => toggleShelf(nowShut)}
            isPicking={isPicking}
            console={consolePlay}
            onPlay={(game) => playIt(game)}
            onMenu={menu.open}
            onHide={() =>
              attempt(
                () => putAway(nowHidden, true),
                () => offer(`${currentName} hidden. The end of the page can bring it back`, () => putAway(nowHidden, false)),
              )
            }
          />
          {onStand && !isNowShut && <ShowsSession gameId={onStand.id} />}
        </View>
      )}
      {hasNow && !hasStand && !isNowHidden && (
        <View style={[styles.width, sides, styles.now]}>
          <View ref={nowPlace} collapsable={false}>
            {now(false)}
          </View>
          {/* Shut, it has no clock, and the bar at the bottom comes back. */}
          {!isNowShut && <ShowsSession gameId={playing[0].id} />}
        </View>
      )}
      <View style={[styles.width, styles.choices, isStacked && styles.stacked, isBookcase && !hasStand && (!hasNow || isNowHidden) && styles.underNames, sides]}>
        <Dropdown
          label="Show"
          options={usefulFilters(games, filter, collections)}
          value={filter}
          onChange={visit}
          markFor={markFor}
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
      {isFront &&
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
      {isFront && queue.length > 0 && isBookcase && queueShelf()}
      {isFront &&
        queue.length > 0 &&
        !isBookcase &&
        extraShelf(
          'upNext',
          isQueueShut,
          <ShelfHeading
            mark={<StatusTag state="upNext" />}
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
            <View style={[sides, styles.list]}>{rows(queue, 'upNext', queue)}</View>
          ) : (
            <GameShelf
              id="upNext"
              games={queue}
              coverWidth={onShelfWidth}
              sides={sides}
              isShared={isShared}
              onMenu={menu.open}
            />
          ),
        )}
      {isFront && candidates(games, anyGame).length > 0 && (
        <View style={[styles.width, sides, styles.pick]}>
          <Button label="What should I play?" kind="quiet" small onPress={() => router.push('/pick')} />
        </View>
      )}
      {!isYearOnShelf && year}
      {isBookcase && onShelves && (
        <View style={styles.width}>
          <BoardFront height={18} />
        </View>
      )}
    </View>
  );

  const page = (
    <GameDragArea
      dragger={dragger}
      host={host}
      order={[
        ...shown.map(({ id, playState }) => `${id} ${playState} ${poses.apartOn(playState)(id)} ${poses.of(playState)(id)}`),
        ...queue.map(({ id }) => `${id} ${poses.apartOn('upNext')(id)} ${poses.of('upNext')(id)}`),
        onStand?.id,
      ].join()}
      style={styles.fill}>
      <View
        onTouchStart={(event) => {
          const at = where(event);
          besideGames.current = dragger.isTouched || at.y < (rectOf(listStart.current)?.y ?? 0) ? null : at;
        }}
        onTouchMove={(event) => {
          const [from, at] = [besideGames.current, where(event)];
          if (from && Math.hypot(at.x - from.x, at.y - from.y) > 8) besideGames.current = null;
        }}
        // A tap on the empty shelf. Scrolling keeps the chosen one.
        onTouchEnd={() => {
          if (chosen && besideGames.current) choose(null);
        }}
        style={[styles.fill, { paddingTop: insets.top + space.md }]}
        {...coveredBy(full)}>
        {/* Outside the list, so the heading can never scroll out of reach. */}
        <View style={[styles.width, styles.header, isStacked && styles.stacked, sides]}>
          <AppText variant="screenTitle" style={styles.headerText} accessibilityLiveRegion="polite">
            {isPicking ? `${picking.count} selected` : mainTabs.index}
          </AppText>
          {isPicking && <Button label="Done" kind="quiet" small onPress={picking.stop} />}
          {!isPicking && (
            <View style={styles.actions}>
              <IconButton
                icon={isList ? 'covers' : 'list'}
                label={isList ? 'Show covers' : 'Show a list'}
                onPress={() => void settings.set('libraryView', isList ? 'covers' : 'list')}
              />
              <IconButton icon="search" label="Search your journal" onPress={() => router.push('/search')} />
              <TourSpot step="library">
                <Button label="+ Game" accessibilityLabel="Add a game" kind="quiet" small onPress={addGame} />
              </TourSpot>
              <IconButton
                icon="pad"
                label="Notepad mode"
                hint="Shows your games as folders and pages"
                onPress={() => openNotepad()}
              />
            </View>
          )}
        </View>
        {isPicking ? (
          <View style={[styles.width, styles.picks, sides]}>
            <Button
              label={`Select all ${shown.length}`}
              kind="quiet"
              small
              disabled={shown.length === 0 || picking.hasAll(shown)}
              onPress={() => picking.pickAll(shown)}
            />
            <Button
              label="Clear"
              accessibilityLabel="Clear what is selected"
              kind="quiet"
              small
              disabled={picking.count === 0}
              onPress={picking.clear}
            />
            {/* It has its place beside the names of the bookcases, when there are any. */}
            {bookcases.length < 2 && turnPicked}
            {picking.elsewhere > 0 && (
              <AppText variant="small" style={styles.elsewhere}>
                {picking.elsewhere} not in this list
              </AppText>
            )}
          </View>
        ) : (
          <View style={[styles.width, styles.line, sides]}>
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Opens Your year"
              onPress={() => router.push('/numbers')}
              style={({ pressed }) => [styles.stats, pressed && styles.pressed]}>
              <AppText variant="small" numberOfLines={1} style={styles.statsText}>
                {describeLibrary(games, twoPane ? 4 : 3)}
              </AppText>
              <AppText variant="small" tone="link">
                &gt;
              </AppText>
            </Pressable>
            {bookcases.length < 2 && turnPicked}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Select games"
              accessibilityHint="Changes several games at once"
              onPress={() => {
                setHeldId(null);
                picking.start(chosen?.id);
                choose(null);
              }}
              hitSlop={{ left: 8, right: 8 }}
              style={({ pressed }) => [styles.select, pressed && styles.pressed]}>
              <TabGlyph name="select" color={theme.colors.link} />
              <AppText variant="control" tone="link" style={styles.selectText}>
                Select
              </AppText>
            </Pressable>
          </View>
        )}
        {menu.failed && (
          <AppText tone="danger" style={sides}>
            That didn&apos;t save. Try again.
          </AppText>
        )}
        {isBookcase && bookcases.length > 1 && (
          <BookcaseNames
            bookcases={bookcases}
            here={filter}
            onVisit={visit}
            sides={sides}
            end={turnPicked}
          />
        )}
        {heldGame && isBookcase && onShelves && !isNowHidden && (
          <View style={styles.mini}>
            <MiniConsole game={heldGame} />
          </View>
        )}
        <View ref={listStart} collapsable={false} />
        {onShelves ? (
          <SectionList
            // Each bookcase is a list of its own, so nothing of one shows in the other.
            key={filter}
            onContentSizeChange={(_, height) => {
              if (goTo.current === 0 || height < goTo.current) return;
              scroller.current?.scrollTo({ y: goTo.current, animated: false });
              goTo.current = 0;
            }}
            // A heading, a shelf and its end each: what is in sight, and one more. The others follow at once.
            initialNumToRender={9}
            windowSize={5}
            ref={(list) => {
              scroller.current = (list?.getScrollResponder() ?? null) as ScrollViewInstance | null;
            }}
            ListHeaderComponent={top}
            ListFooterComponent={
              <>
                {bringBack}
                {empty}
              </>
            }
            scrollEnabled={slide !== 'moving' && !isHeld}
            // A tap at the clock would otherwise scroll the shelves behind a box that is up close.
            scrollsToTop={!isUpClose}
            scrollEventThrottle={32}
            onScroll={onScroll}
            sections={shelves.map((shelf) => ({
              ...shelf,
              // With other shelves around it a heading starts afresh, or iOS leaves it where it stuck before.
              key: `${shelf.state} of ${shelves.map(({ state }) => state).join()}`,
              // Side by side most games would be out of sight, and picking needs to see them all.
              data: !isPicking || isBookcase
                ? [shelf.games]
                : closed.includes(`library.${shelf.state}`)
                  ? []
                  : toRows(shelf.games, pickColumns),
            }))}
            keyExtractor={(_, index) => String(index)}
            stickySectionHeadersEnabled
            contentContainerStyle={{ paddingBottom: bottom }}
            renderSectionHeader={({ section: { state, games: onShelf } }) => (
              <View style={styles.cover}>
                <DropArea
                  shelf={state}
                  part="head"
                  isPlain={isBookcase && !closed.includes(`library.${state}`)}>
                  {isBookcase ? (
                    <View style={styles.width}>
                      <SignHeading
                        mark={<StatusTag state={state} />}
                        name={playStates[state]}
                        count={onShelf.length}
                        sides={sides}
                        isClosed={closed.includes(`library.${state}`)}
                        onToggle={() => toggleShelf(`library.${state}`)}
                        poses={onShelf.map(({ id }) => poses.of(state)(id))}
                        onTurn={
                          isPicking
                            ? undefined
                            : (to) =>
                                poses.turn(
                                  state,
                                  onShelf.map(({ id }) => id),
                                  to,
                                )
                        }
                        action={isPicking ? picking.shelfAction(onShelf, playStates[state]) : undefined}
                      />
                    </View>
                  ) : (
                    <View style={[styles.width, sides]}>
                      <ShelfHeading
                        mark={<StatusTag state={state} />}
                        name={playStates[state]}
                        count={onShelf.length}
                        isClosed={closed.includes(`library.${state}`)}
                        onToggle={() => toggleShelf(`library.${state}`)}
                        action={
                          isPicking
                            ? picking.shelfAction(onShelf, playStates[state])
                            : seeAll(onShelf.length, playStates[state], () => visit(state))
                        }
                      />
                    </View>
                  )}
                </DropArea>
              </View>
            )}
            renderSectionFooter={({ section: { state } }) =>
              isYearOnShelf && state === 'playing' ? <>{year}</> : null
            }
            renderItem={({ item, section: { state } }) =>
              isPicking && !isBookcase ? (
                <View ref={refFor(item)} collapsable={false} style={[styles.width, styles.pickRow, sides]}>
                  {item.map((game) => (
                    <View key={game.id} style={{ width: pickWidth }}>
                      <GameCard game={game} titleLines={2} shared={isShared(game)} onShelf {...notHeld} />
                    </View>
                  ))}
                </View>
              ) : isBookcase ? (
                <DropArea shelf={state} part="row" isPlain>
                  <View style={styles.width}>
                    <Snap open={!closed.includes(`library.${state}`)}>
                      {inBookcase(state, item, playStates[state]).shelf}
                    </Snap>
                    {closed.includes(`library.${state}`) && <BoardFront />}
                  </View>
                </DropArea>
              ) : (
                <DropArea shelf={state} part="row">
                  <View style={styles.width}>
                    <Snap open={!closed.includes(`library.${state}`)}>
                      <GameShelf
                        id={state}
                        games={item}
                        coverWidth={onShelfWidth}
                        sides={sides}
                        isShared={isShared}
                        onMenu={menu.open}
                      />
                    </Snap>
                  </View>
                </DropArea>
              )
            }
          />
        ) : (
          <FlatList
            ref={(list) => {
              scroller.current = (list?.getScrollResponder() ?? null) as ScrollViewInstance | null;
            }}
            onLayout={(event) => setListHeight(event.nativeEvent.layout.height)}
            ListHeaderComponent={top}
            ListFooterComponent={bringBack}
            scrollEnabled={slide !== 'moving' && !isHeld}
            // A tap at the clock would otherwise scroll the shelves behind a box that is up close.
            scrollsToTop={!isUpClose}
            scrollEventThrottle={32}
            onScroll={onScroll}
            contentContainerStyle={[isList ? styles.list : styles.rows, { paddingBottom: bottom }]}
            // Rows are built here because FlatList can't change numColumns while open,
            // and unfolding the phone does exactly that.
            data={toRows(shown, perRow)}
            keyExtractor={(row) => row[0].id}
            renderItem={({ item: row }) => (
              <DropArea shelf={flat} part="row">
                <View ref={refFor(row)} collapsable={false} style={[styles.width, sides]}>
                  {isList ? (
                    rows(row, flat, shown)
                  ) : (
                    <View style={[styles.row, { gap: gapFor(grid, contentWidth) }]}>
                      {row.map((game) => (
                        <GameSpot
                          key={game.id}
                          game={game}
                          shelf={flat}
                          among={shown}
                          style={{ width: grid.coverWidth }}>
                          {(hold, moves) => (
                            <GameCard
                              game={game}
                              titleLines={grid.titleLines}
                              shared={isShared(game)}
                              onMenu={() => menu.open(game)}
                              onHold={hold}
                              moves={moves}
                            />
                          )}
                        </GameSpot>
                      ))}
                    </View>
                  )}
                </View>
              </DropArea>
            )}
            ListEmptyComponent={
              <AppText tone="textMuted" style={sides}>
                Nothing here right now.
              </AppText>
            }
          />
        )}
        <View ref={listEnd} collapsable={false} />
        {isPicking && picking.bar(sides, isBookcase && onShelves ? 'Tap games, then drag one of them' : undefined)}
      </View>
      {isPicking && heldId && !(isBookcase && onShelves) && (
        <IntoSight
          target={heldRow}
          start={listStart}
          end={listEnd}
          scroller={scroller}
          scrolled={scrolled}
          guess={guessHeld}
        />
      )}
      {upClose.boxes}
      {consolePlay.layer}
      {picking.menus}
      <FullWindow full={full} onBack={() => setIsFull(false)} viewOf={() => nowPlace.current}>
        {() => playing.length > 0 && now(true)}
      </FullWindow>
      {menu.menu}
    </GameDragArea>
  );
  return (
    <Selecting value={picking.context}>
      <Choosing value={choosing}>{page}</Choosing>
    </Selecting>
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
    line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    select: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.xs },
    selectText: { fontSize: 15 },
    picks: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: space.sm,
      paddingBottom: space.sm,
    },
    elsewhere: { flexShrink: 1 },
    pickRow: {
      flexDirection: 'row',
      gap: pickGap,
      paddingTop: space.sm,
      paddingBottom: space.md,
    },
    stats: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space.sm,
    },
    statsText: { flexShrink: 1 },
    now: { paddingBottom: space.md },
    // Over the shelves, so nothing moves when it comes.
    mini: { height: 0, zIndex: 5 },
    back: { paddingTop: space.md },
    pick: { paddingBottom: space.sm },
    pinned: { paddingBottom: space.md },
    // Right under the names of the bookcases.
    underNames: { marginTop: space.sm },
    choices: { flexDirection: 'row', gap: space.sm, paddingBottom: space.sm },
    // Headings stay on top while their shelf scrolls away under them.
    cover: { backgroundColor: colors.background },
    headerText: { flexGrow: 1, flexShrink: 1 },
    rows: { gap: rowGap },
    list: { gap: space.sm, paddingBottom: space.sm },
    actions: { flexDirection: 'row', gap: space.sm },
    row: { flexDirection: 'row' },
    fillRow: { flex: 1 },
    underQueue: { height: space.md },
    drops: { paddingTop: space.md },
    pressed: { opacity: 0.6 },
  });
