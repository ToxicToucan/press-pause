/**
 * Home: the game being played, and the library as a bookcase, shelves or a list. What a drop does
 * is in home-drops.tsx, and the top of the page in home-header.tsx.
 */

import { router, useNavigation, useScrollToTop } from 'expo-router';
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  FlatList,
  SectionList,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';

import { useTouchOrMouse } from '@/components/touch/touch-or-mouse';
import { AppText } from '@/components/ui/app-text';
import { BoardFront } from '@/components/bookcase/shelf-boards';
import { useConsolePlay } from '@/components/bookcase/console-play';
import { CurrentGame, currentName, DropSpots } from '@/components/bookcase/current-game';
import { BookcaseNames, TurnPicked } from '@/components/bookcase/bookcase-names';
import { SignHeading } from '@/components/bookcase/sign-heading';
import type { StandHandle } from '@/components/bookcase/stand';
import type { Slide } from '@/components/page/box-context';
import { Button } from '@/components/ui/button';
import { useFilterMark } from '@/components/library/collection-mark';
import { coverHeight, coverWidth } from '@/components/pictures/cover-scenes';
import { PinnedEntries } from '@/components/journal/pinned-entries';
import { Collapsible } from '@/components/touch/motion';
import { coveredBy, FullWindow } from '@/components/page/full-window';
import { GameBookshelf } from '@/components/library/game-bookshelf';
import { GameCard, GameRow } from '@/components/library/game-card';
import { DropArea, GameSpot, useDragging, useGameDragger } from '@/components/library/drag/drag-area';
import { fingerAt } from '@/components/touch/fingers';
import { type ShelfId } from '@/components/library/drag/game-dragger';
import { HomeHistory, StepButtons, useHomeSteps } from '@/components/library/home-history';
import { HomeHeader } from '@/components/library/home-header';
import { HomeDragArea } from '@/components/library/home-drops';
import { ShowAndSort } from '@/components/library/view-menu';
import { Welcome } from '@/components/library/welcome';
import { useGameMenu } from '@/components/library/game-menu';
import { fitsOnShelf, GameShelf, glowRoom, ShelfHeading } from '@/components/library/game-shelf';
import { IntoSight } from '@/components/page/scroll-into-view';
import { NowPlaying, usePickNow } from '@/components/session/now-playing';
import { rectOf } from '@/components/ui/rect';
import { Choosing, Selecting, usePicking, type Chosen } from '@/components/library/selecting';
import { ShowsSession } from '@/components/session/shown-session';
import { useStatusChange } from '@/components/library/status-menu';
import { StatusTag } from '@/components/library/status-tag';
import { useSteadyScroll } from '@/components/page/scroll-position';
import { useStripBack } from '@/components/tabs/strip-back';
import { TabGlyph } from '@/components/tabs/tab-box';
import { useMessageHeight, useUndo } from '@/components/ui/undo';
import { useUpClose } from '@/components/library/up-close';
import { putBackWords } from '@/components/bookcase/put-back';
import { YearOnHome } from '@/components/library/year-on-home';
import { nextPose } from '@/domain/shelves/bookcase';
import { playStates, type Game } from '@/domain/games/game';
import {
  collectionOf,
  filterGames,
  nowPlaying,
  shelfOrder,
  sortGames,
  toShelves,
  upNext,
  usefulFilters,
  type LibraryFilter,
  type NowPicked,
} from '@/domain/games/library';
import type { Pose } from '@/domain/shelves/shelf';
import { anyGame, candidates, pickSources } from '@/domain/games/pick';
import { countGames } from '@/domain/games/year';
import { useClosedBoxes, useSetClosed } from '@/state/closed-boxes';
import { useJournal } from '@/state/journal-context';
import {
  enoughHints,
  useCoverGlow,
  useLibraryView,
  useNowPicked,
  useShelfMatches,
  useShelfStyle,
  useTurnHints,
} from '@/state/preferences';
import { useCollections, useOpenSessions, usePinned, useRunningGame, useShelvedGames } from '@/state/records';
import { buzz } from '@/state/haptics';
import { showNextSoon } from '@/state/title-queue';
import { useReadyPhotos } from '@/state/pictures/photos';
import { useShelfPoses } from '@/state/shelf-poses';
import { play } from '@/state/sounds';
import { space, useStyles, useTheme, type Theme } from '@/theme';
import { maxContentWidth, useLayout, useScreenInsets } from '@/theme/layout';
import { gapFor, rowGap, shelfFor } from '@/theme/shelf';

/** Cuts a list of games into rows of so many each. */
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

/** The first tab. Around it is the history of changes, which the Undo and Redo buttons walk through. */
export default function HomeScreen() {
  return (
    <HomeHistory>
      <Home />
    </HomeHistory>
  );
}

/**
 * Home itself. It decides what is on the page and what a tap, a swipe or a drop does. The parts it is built
 * from are in `components/library`. It reads from top to bottom like this: what the page knows, what
 * happens when something is touched, the pieces of the page, and last the page itself.
 */
function Home() {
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
  const covered = useMessageHeight();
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
  const matches = useShelfMatches();
  const hints = useTurnHints();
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
  // Which games are on the page now, in the order they are shown.
  const shown =
    !games || !sort || !order
      ? []
      : filter === 'upNext'
        ? upNext(games)
        : sortGames(filterGames(games, filter), sort, order);
  const picking = usePicking(games, shown, collections);
  /** Held and let go. It loses that with a tap on anything else. */
  const [chosen, choose] = useState<Chosen | null>(null);
  const seeHints = (seen: number) => void settings.set('turnHintsSeen', String(seen)).catch(() => undefined);
  const hasHint = hints && (hints.when === 'always' || (hints.when === 'few' && hints.seen < enoughHints));
  const choosing = {
    chosen,
    choose,
    hint: hasHint
      ? {
          onShown: () => hints.when === 'few' && seeHints(hints.seen + 1),
          onSwiped: () => hints.when === 'few' && seeHints(enoughHints),
        }
      : undefined,
  };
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
  const touches = useTouchOrMouse({
    onTouchStart: (event) => {
      const at = fingerAt(event);
      besideGames.current = dragger.isTouched || at.y < (rectOf(listStart.current)?.y ?? 0) ? null : at;
    },
    onTouchMove: (event) => {
      const [from, at] = [besideGames.current, fingerAt(event)];
      if (from && Math.hypot(at.x - from.x, at.y - from.y) > 8) besideGames.current = null;
    },
    // A tap on the empty shelf. Scrolling keeps the chosen one.
    onTouchEnd: () => {
      if (chosen && besideGames.current) choose(null);
    },
  });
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
  // The game that was just put on the stand is there at once. The saved answer catches up a moment later.
  const onStand =
    games &&
    open &&
    nowPlaying(
      games,
      running?.gameId,
      open,
      wanted && !(picked && picked.at > wanted.at) ? wanted : picked,
      true,
    )[0];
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
      return () =>
        scroller.current?.scrollTo({ y: Math.max(0, y + topHeight.current - before), animated: true });
    },
    top: insets.top,
  });
  const putOnStand = (game: Game) => {
    if (onStand?.id === game.id) return;
    setWanted({ id: game.id, at: new Date().toISOString() });
    void pickNow(game.id);
  };
  /** Puts it on the stand right away, and plays it. Its play state stays as it is. */
  const playIt = (game: Game, ...how: Tail<Parameters<typeof consolePlay.play>>) => {
    if (consolePlay.isBusy) return;
    putOnStand(game);
    if (closed?.includes(nowShut)) void putAway(nowShut, false);
    consolePlay.play(game, ...how);
  };
  // The box that was tapped and is held in front of the player, over the page.
  const upClose = useUpClose({
    dragger,
    games: games?.filter(({ archivedAt }) => !archivedAt),
    width: bookWidth,
    poseOn: (shelf, id) => (shelf === 'stand' || !poses ? 'cover' : poses.of(shelf)(id)),
    rowOn: (shelf) =>
      shelf === 'upNext' ? upNext(games ?? []) : shown.filter(({ playState }) => playState === shelf),
    onMenu: menu.openFromBack,
    onTurned: (shelf, { id, title }, pose) => {
      if (!poses || shelf === 'stand') return;
      const was = poses.of(shelf)(id);
      const turnIt = () => {
        poses.stand(shelf, [id], pose);
        offer(`${title} stands as a ${pose} now`, async () => poses.stand(shelf, [id], was), {
          again: turnIt,
        });
      };
      turnIt();
    },
    onConsole: standsHere ? playIt : undefined,
  });
  // Goes to another bookcase, and remembers how far this one was scrolled for when the player comes back.
  const visit = (next: LibraryFilter) => {
    left.set(filter, scrolled.current);
    goTo.current = left.get(next) ?? 0;
    scrolled.restart();
    choose(null);
    setFilter(next);
  };
  // One long text that differs as soon as anything on the shelves does. The history compares it to know
  // when the games moved because of something else, and its steps no longer fit.
  const stamp = useMemo(
    () =>
      games && collections
        ? JSON.stringify([
            games.map(({ id, playState, queuePosition, favorite, archivedAt, collectionIds }) => [
              id,
              playState,
              queuePosition,
              favorite,
              archivedAt,
              collectionIds,
            ]),
            sort,
            order,
            collections.map(({ id }) => id),
          ])
        : null,
    [games, collections, sort, order],
  );
  useHomeSteps(filter, (where) => visit(where as LibraryFilter), stamp);
  // Back in the strip leaves another bookcase, and puts a box back first.
  useStripBack(() => visit('all'), filter !== 'all');
  useStripBack(upClose.close, upClose.canClose, putBackWords);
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
  // Nothing is drawn until everything is there. Otherwise boxes would jump as each answer comes in.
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
  // While picking, the covers stand in a grid. This is how many fit beside each other, and how wide each
  // is.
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
  const filters = usefulFilters(games, filter, collections);
  const filterName = filters.find(({ id }) => id === filter)?.label ?? '';
  const isNamed = isBookcase && bookcases.length > 1 && bookcases.some(({ id }) => id === filter);
  /** Not every game is listed, and nothing else on the page says so. */
  const isSomeOnly = !isWhole && !isNamed;
  const viewChoices = { isList, filter, filters, markFor, onFilter: visit, sort };
  const bottom = insets.bottom + space.md + covered;
  const sides = {
    paddingLeft: space.lg + insets.left,
    paddingRight: space.lg + insets.right,
  };
  const grid = shelfFor({
    width: contentWidth,
    height: (listHeight ?? windowHeight - insets.top - (rail ? 80 : 160)) - bottom + covered - glowRoom,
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

  // Games as lines of a list, in one or two columns.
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
  /** Turns games where they stand. Undo puts each back as it stood. */
  const turnThem = (shelf: Shelf, ids: string[], to: Pose, before = ids.map(poses.of(shelf))) => {
    poses.turn(shelf, ids, to);
    const title = ids.length === 1 && games.find(({ id }) => id === ids[0])?.title;
    offer(
      `Turned ${title || countGames(ids.length)}`,
      async () => {
        for (const pose of ['cover', 'spine', 'lying'] as const) {
          const some = ids.filter((_, at) => before[at] === pose);
          if (some.length > 0) poses.stand(shelf, some, pose);
        }
      },
      { quiet: true, again: () => turnThem(shelf, ids, to, before) },
    );
  };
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
    offer(
      `Turned ${countGames(groups.flatMap(({ ids }) => ids).length)}`,
      async () => {
        turnedLast.current = null;
        for (const { shelf, ids, pose } of before) if (ids.length > 0) poses.stand(shelf, ids, pose);
      },
      { key: goesOn ? key : `${key} ${now}`, again: () => turnTogether(groups, to) },
    );
  };
  // One shelf of the bookcase, with what its heading needs: how the games on it stand, and how to turn them
  // all.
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
          onTurn={(ids, to) => turnThem(id, ids, to)}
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
        turnThem(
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
        <Collapsible open={!isClosed}>{content}</Collapsible>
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
  // A hidden stand can be brought back here, at the end of the page.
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
    showNextSoon();
  };
  /** What a drop needs to know. What it does is in home-drops.tsx. */
  const home = {
    journal,
    settings,
    lists,
    many,
    games,
    shown,
    queue,
    sort,
    order,
    filter,
    collections,
    bookcases,
    poses,
    picked,
    onStand,
    isBookcase,
    isPicking,
    attempt,
    offer,
    changeStatus,
    playIt,
    putOnStand,
    choose,
    onFlip: upClose.flip,
    matches,
    clearPicked: picking.clear,
    letGoOfStand: () => setWanted(null),
    showAll: () => {
      left.delete('all');
      visit('all');
    },
    onStay: menu.open,
    page: {
      still: (on: boolean) => scroller.current?.setNativeProps?.({ scrollEnabled: !on }),
      scrollBy: (distance: number) =>
        scroller.current?.scrollTo({ y: scrolled.by(distance), animated: false }),
      top: () => rectOf(listStart.current)?.y ?? null,
    },
  };
  const isChosen = (id: string) => (isPicking ? picking.context?.ids.has(id) : chosen?.id === id);
  const pickedPerShelf = [
    ...(isPicking ? [] : [{ state: 'upNext' as const, games: queue }]),
    ...shelves,
  ].flatMap(({ state, games: row }) => {
    const ids = row.map(({ id }) => id).filter(isChosen);
    return ids.length > 0 && (isPicking || chosen?.shelf === state) ? [{ state, ids }] : [];
  });
  /** Turns the selected games where they stand, so that all of them end up the same way. */
  const turnPicked = isPicking && isBookcase && onShelves && poses && pickedPerShelf.length > 0 && (
    <TurnPicked
      count={pickedPerShelf.flatMap(({ ids }) => ids).length}
      onPress={() => {
        const next = nextPose(pickedPerShelf.flatMap(({ state, ids }) => ids.map(poses.of(state))));
        buzz('pick');
        play('turn');
        turnTogether(
          pickedPerShelf.map(({ state, ids }) => ({ shelf: state, ids })),
          next,
        );
      }}
    />
  );
  const isPinnedShut = !closed.includes(pinnedShelf);
  const isQueueShut = closed.includes('library.upNext');
  // Some views have a button of their own, such as Reorder for Up next.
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
          <Collapsible open={!isQueueShut}>{shelf}</Collapsible>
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
                () =>
                  offer(`${currentName} hidden. The end of the page can bring it back`, () =>
                    putAway(nowHidden, false),
                  ),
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
      {(isPicking || isSomeOnly) && (
        <View
          style={[
            styles.width,
            styles.choices,
            isStacked && styles.stacked,
            isBookcase && !hasStand && (!hasNow || isNowHidden) && styles.underNames,
            sides,
          ]}>
          {isPicking ? (
            <ShowAndSort {...viewChoices} />
          ) : (
            // The names of the bookcases say it themselves.
            <Button
              label={`Only ${filterName} ×`}
              accessibilityLabel={`Only ${filterName}. Show all games`}
              kind="quiet"
              small
              onPress={() => visit('all')}
            />
          )}
          {twoPane && more}
        </View>
      )}
      {(!twoPane || !isSomeOnly) && more && <View style={[styles.width, styles.choices, sides]}>{more}</View>}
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

  // The page itself. In the bookcase and on simple shelves the games stand in sections. Otherwise they are
  // one list in rows.
  const page = (
    <HomeDragArea
      dragger={dragger}
      home={home}
      order={[
        ...shown.map(
          ({ id, playState }) =>
            `${id} ${playState} ${poses.apartOn(playState)(id)} ${poses.of(playState)(id)}`,
        ),
        ...queue.map(({ id }) => `${id} ${poses.apartOn('upNext')(id)} ${poses.of('upNext')(id)}`),
        onStand?.id,
      ].join()}
      style={styles.fill}>
      <View {...touches} style={[styles.fill, { paddingTop: insets.top + space.md }]} {...coveredBy(full)}>
        <HomeHeader
          games={games}
          shown={shown}
          picking={picking}
          view={viewChoices}
          isStacked={isStacked}
          sides={sides}
          // It has its place beside the names of the bookcases, when there are any.
          end={
            bookcases.length < 2 && (
              <>
                <StepButtons isApart />
                {turnPicked}
              </>
            )
          }
          onSelect={() => {
            setHeldId(null);
            picking.start(chosen?.id);
            choose(null);
          }}
        />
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
            end={
              <>
                <StepButtons />
                {turnPicked}
              </>
            }
          />
        )}
        {heldGame && isBookcase && onShelves && (
          <View style={styles.mini}>
            <DropSpots game={heldGame} canPlay={!isNowHidden} />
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
              data:
                !isPicking || isBookcase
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
                                turnThem(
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
                    <Collapsible open={!closed.includes(`library.${state}`)}>
                      {inBookcase(state, item, playStates[state]).shelf}
                    </Collapsible>
                    {closed.includes(`library.${state}`) && <BoardFront />}
                  </View>
                </DropArea>
              ) : (
                <DropArea shelf={state} part="row">
                  <View style={styles.width}>
                    <Collapsible open={!closed.includes(`library.${state}`)}>
                      <GameShelf
                        id={state}
                        games={item}
                        coverWidth={onShelfWidth}
                        sides={sides}
                        isShared={isShared}
                        onMenu={menu.open}
                      />
                    </Collapsible>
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
        {isPicking &&
          picking.bar(sides, isBookcase && onShelves ? 'Tap games, then drag one of them' : undefined)}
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
    </HomeDragArea>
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
    stacked: { flexDirection: 'column', alignItems: 'stretch' },
    pickRow: {
      flexDirection: 'row',
      gap: pickGap,
      paddingTop: space.sm,
      paddingBottom: space.md,
    },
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
    rows: { gap: rowGap },
    list: { gap: space.sm, paddingBottom: space.sm },
    row: { flexDirection: 'row' },
    fillRow: { flex: 1 },
    underQueue: { height: space.md },
    drops: { paddingTop: space.md },
  });
