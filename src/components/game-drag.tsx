import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import {
  Animated,
  Dimensions,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';

import { cardSpot, makeCardRoom, type DropSpot, type Frame, type Shift } from '@/domain/boxes';
import type { Game, PlayState } from '@/domain/game';
import { buzz, isStill } from '@/state/feel';
import { borderWidth, heavyBorder, space, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from './app-text';
import { Cover } from './cover';
import { coverHeight, coverWidth } from './cover-scenes';
import { MakesRoom, stayMs, useMovement } from './feel';
import { rectOf, type Rect } from './rect';
import { Bin, TrashBin, type Binning } from './trash-bin';

/** A play state, the line of games to play next, or every game together. */
export type ShelfId = PlayState | 'upNext' | 'all';

export type GameDrop = {
  game: Game;
  from: ShelfId;
  to: ShelfId;
  /** Next to which game, by its ID. */
  spot: DropSpot | null;
};

type Point = { x: number; y: number };
type Held = { game: Game; from: ShelfId; rect: Rect | null };

type State = {
  held: Held | null;
  /** The finger has moved since, so it is being dragged. */
  isMoving: boolean;
  over: { shelf: ShelfId; spot: DropSpot | null } | null;
  /** How far games move to open a gap, by shelf and ID. */
  room: Record<string, Shift>;
  /** Dropped, and waiting for the shelves to be drawn with it in its new place. */
  isLanding: boolean;
};

type Host = {
  onDrop: (drop: GameDrop) => void;
  /** Held, and never moved. */
  onStay: (game: Game) => void;
  /** Whether a game gets a place between the others there. */
  canPlace: (from: ShelfId, to: ShelfId) => boolean;
  scrollBy: (distance: number) => void;
  /** What the trash bin does with a game from that shelf. */
  toBin: (game: Game, from: ShelfId) => Binning;
};

const nothing: State = { held: null, isMoving: false, over: null, room: {}, isLanding: false };
const tickMs = 33;
/** A finger that holds still moves this much anyway. */
const steady = 8;
const scrollStep = 14;
/** Close to an edge things start to scroll. The heading of the page takes up more at the top. */
const near = { top: 150, bottom: 80, side: 44 };
/** Something held there already has to be moved this much further first. */
const meant = 24;
/** Saving never takes this long, unless it fails. */
const longestSave = 500;

const where = ({ nativeEvent }: GestureResponderEvent): Point => {
  const { pageX, pageY } = nativeEvent.touches[0] ?? nativeEvent;
  return { x: pageX, y: pageY };
};

/**
 * Dragging a game to another place or shelf. The game itself stays in its shelf, because taking it
 * out would lose the touch. A picture of it follows the finger instead, over the whole page.
 */
export class GameDragger {
  state = nothing;
  readonly offset = new Animated.ValueXY();
  readonly bin = new Bin();
  private host: Host | null = null;
  private listeners = new Set<() => void>();
  private cards = new Map<string, { shelf: ShelfId; id: string; view: ViewInstance }>();
  private areas = new Map<string, { shelf: ShelfId; view: ViewInstance }>();
  private shelves = new Map<ShelfId, (distance: number) => void>();
  private finger: Point = { x: 0, y: 0 };
  private start: Point = { x: 0, y: 0 };
  private stay: ReturnType<typeof setTimeout> | undefined;
  private landing: ReturnType<typeof setTimeout> | undefined;
  private ticking: ReturnType<typeof setInterval> | undefined;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  get = () => this.state;
  private set(next: State) {
    this.state = next;
    for (const listener of this.listeners) listener();
  }

  serve(host: Host) {
    this.host = host;
  }
  addCard(shelf: ShelfId, id: string, view: ViewInstance | null) {
    const key = `${shelf}/${id}`;
    if (view) this.cards.set(key, { shelf, id, view });
    else this.cards.delete(key);
  }
  /** A shelf is its heading and its row. */
  addArea(shelf: ShelfId, part: string, view: ViewInstance | null) {
    const key = `${part}/${shelf}`;
    if (view) this.areas.set(key, { shelf, view });
    else this.areas.delete(key);
  }
  addShelf(shelf: ShelfId, scrollBy: ((distance: number) => void) | null) {
    if (scrollBy) this.shelves.set(shelf, scrollBy);
    else this.shelves.delete(shelf);
  }

  lift(game: Game, from: ShelfId) {
    buzz('hold');
    this.stop();
    this.start = this.finger;
    this.offset.setValue({ x: 0, y: 0 });
    this.set({
      ...nothing,
      held: { game, from, rect: rectOf(this.cards.get(`${from}/${game.id}`)?.view) },
    });
    this.stay = setTimeout(() => this.keepHolding(), stayMs);
  }
  private keepHolding() {
    const { held } = this.state;
    this.stop();
    if (held) this.host?.onStay(held.game);
  }
  touch = (event: GestureResponderEvent) => {
    this.finger = where(event);
  };
  move = (event: GestureResponderEvent) => {
    this.finger = where(event);
    if (!this.state.held || this.state.isLanding) return;
    const by = { x: this.finger.x - this.start.x, y: this.finger.y - this.start.y };
    if (!this.state.isMoving) {
      if (Math.max(Math.abs(by.x), Math.abs(by.y)) < steady) return;
      clearTimeout(this.stay);
      this.set({ ...this.state, isMoving: true });
      this.ticking = setInterval(() => this.tick(), tickMs);
    }
    this.offset.setValue(by);
    const { held } = this.state;
    this.bin.follow(this.finger, this.host?.toBin(held.game, held.from) ?? null);
    this.look();
  };
  /** Also without a finger, from an action for VoiceOver. */
  drop(drop: GameDrop) {
    this.host?.onDrop(drop);
  }
  release = () => {
    const { held, isMoving, over } = this.state;
    if (!held || this.state.isLanding) return;
    if (!isMoving) return this.keepHolding();
    if (this.bin.drop()) return this.land();
    const moves = over && (over.shelf !== held.from || Object.keys(this.state.room).length > 0);
    if (moves) this.land();
    else this.stop();
    if (!over) return;
    buzz('tick');
    this.drop({ game: held.game, from: held.from, to: over.shelf, spot: over.spot });
  };
  private land() {
    clearInterval(this.ticking);
    this.set({ ...this.state, isLanding: true });
    this.landing = setTimeout(this.stop, longestSave);
  }
  stop = () => {
    this.bin.close();
    clearTimeout(this.stay);
    clearInterval(this.ticking);
    clearTimeout(this.landing);
    if (this.state.held) this.set(nothing);
  };
  /** The shelves have changed. */
  settle() {
    if (this.state.isLanding) this.stop();
  }

  private tick() {
    if (this.bin.get().isOver) return;
    const { x, y } = this.finger;
    const window = Dimensions.get('window');
    const isUp = y < Math.min(near.top, this.start.y - meant);
    const isDown = y > Math.max(window.height - near.bottom, this.start.y + meant);
    const down = isUp ? -scrollStep : isDown ? scrollStep : 0;
    if (down) this.host?.scrollBy(down);
    const { over } = this.state;
    const row = over && rectOf(this.areas.get(`row/${over.shelf}`)?.view);
    if (row && y >= row.y && y <= row.y + row.height) {
      const across = x < row.x + near.side ? -scrollStep : x > row.x + row.width - near.side ? scrollStep : 0;
      if (across) this.shelves.get(over.shelf)?.(across);
    }
    this.look();
  }

  private framesOf(shelf: ShelfId): Frame[] {
    return [...this.cards.values()].flatMap((card) => {
      const rect = card.shelf === shelf && rectOf(card.view);
      return rect ? [{ id: card.id, ...rect }] : [];
    });
  }

  /**
   * The shelf at this height. Everything from the end of the shelf above it is its heading. A heading
   * is only asked itself when it has no row: iOS can say where one that sticks to the top used to be.
   */
  private shelfAt(y: number): ShelfId | null {
    const areas = [...this.areas]
      .filter(([key, { shelf }]) => key.startsWith('row/') || !this.areas.has(`row/${shelf}`))
      .flatMap(([, { shelf, view }]) => {
        const rect = rectOf(view);
        return rect ? [{ shelf, end: rect.y + rect.height }] : [];
      })
      .sort((a, b) => a.end - b.end);
    return (areas.find(({ end }) => end >= y) ?? areas.at(-1))?.shelf ?? null;
  }

  /** What is under the finger now. */
  private look() {
    const { held, over } = this.state;
    if (!held) return;
    if (this.bin.get().isOver) {
      if (over) this.set({ ...this.state, over: null, room: {} });
      return;
    }
    const shelf = this.shelfAt(this.finger.y);
    if (!shelf) return;
    const { id } = held.game;
    const there = this.framesOf(shelf);
    const others = there.filter((card) => card.id !== id);
    const spot = this.host?.canPlace(held.from, shelf) ? cardSpot(others, this.finger) : null;
    if (over?.shelf === shelf && over.spot?.id === spot?.id && over.spot?.side === spot?.side) return;
    const room: State['room'] = {};
    const add = (name: ShelfId, shifts: Record<string, Shift>) => {
      for (const [card, shift] of Object.entries(shifts)) room[`${name}/${card}`] = shift;
    };
    if (spot) add(shelf, makeCardRoom(there, id, spot));
    if (shelf !== held.from) add(held.from, makeCardRoom(this.framesOf(held.from), id, null));
    this.set({ ...this.state, over: { shelf, spot }, room });
  }
}

const DraggerContext = createContext<GameDragger | null>(null);

/** Everything on the page that can be dragged or dropped on goes inside. `host` says what happens. */
export function GameDragArea({
  dragger,
  host,
  order,
  style,
  children,
}: PropsWithChildren<{
  dragger: GameDragger;
  host: Host;
  /** Changes when a game has another place. */
  order: string;
  style: ViewStyle;
}>) {
  useEffect(() => dragger.serve(host));
  useEffect(() => dragger.stop, [dragger]);
  // Before it is drawn, or the others would jump back first.
  useLayoutEffect(() => dragger.settle(), [dragger, order]);
  const [page, setPage] = useState<ViewInstance | null>(null);
  return (
    <DraggerContext value={dragger}>
      <View ref={setPage} collapsable={false} style={style}>
        {children}
        <Ghosts dragger={dragger} page={page} />
        <TrashBin bin={dragger.bin} />
      </View>
    </DraggerContext>
  );
}

export const useGameDragger = () => useState(() => new GameDragger())[0];

/** Whether a game is held, and whether it is on its way. */
export function useDragging(dragger: GameDragger) {
  const isHeld = useSyncExternalStore(dragger.subscribe, () => dragger.get().held !== null);
  const isMoving = useSyncExternalStore(dragger.subscribe, () => dragger.get().isMoving);
  return { isHeld, isMoving };
}

type SpotProps = {
  game: Game;
  shelf: ShelfId;
  /** All games there, in order, for moving one with VoiceOver. */
  among: Game[];
  style?: ViewStyle;
  children: (hold: () => void, moves: { label: string; onPress: () => void }[]) => ReactNode;
};

/** The place of one game on a shelf. */
export function GameSpot({ game, shelf, among, style, children }: SpotProps) {
  const dragger = use(DraggerContext);
  if (!dragger) throw new Error('GameSpot needs a GameDragArea around it');
  const { id } = game;
  const styles = useStyles(makeStyles);
  const isHeld = useSyncExternalStore(dragger.subscribe, () => {
    const { held } = dragger.get();
    return held?.game.id === id && held.from === shelf;
  });
  const isMoving = useSyncExternalStore(dragger.subscribe, () => dragger.get().isMoving);
  const by = useSyncExternalStore(dragger.subscribe, () => dragger.get().room[`${shelf}/${id}`]);
  // The others close up, so it can't be seen in its old place as well.
  const isGone = useSyncExternalStore(dragger.subscribe, () => {
    const { over } = dragger.get();
    return isHeld && over !== null && (over.shelf !== shelf || over.spot !== null);
  });
  const view = useCallback(
    (next: ViewInstance | null) => dragger.addCard(shelf, id, next),
    [dragger, shelf, id],
  );
  const at = among.findIndex((one) => one.id === id);
  const beside = (label: string, next: Game | undefined, where: DropSpot['side']) =>
    next
      ? [
          {
            label,
            onPress: () => dragger.drop({ game, from: shelf, to: shelf, spot: { id: next.id, side: where } }),
          },
        ]
      : [];
  return (
    <View
      ref={view}
      collapsable={false}
      onTouchStart={dragger.touch}
      onTouchMove={dragger.move}
      onTouchEnd={dragger.release}
      onTouchCancel={dragger.stop}
      style={[style, isHeld && styles.held, isGone && styles.gone]}>
      <MakesRoom isOn={isMoving} by={by}>
        {children(
          () => dragger.lift(game, shelf),
          [
            ...beside('Move earlier', among[at - 1], 'before'),
            ...beside('Move later', among[at + 1], 'after'),
          ],
        )}
      </MakesRoom>
    </View>
  );
}

/** A part of a shelf that a game can be dropped on. */
export function DropArea({
  shelf,
  part,
  children,
}: PropsWithChildren<{ shelf: ShelfId; part: 'head' | 'row' }>) {
  const dragger = use(DraggerContext);
  if (!dragger) throw new Error('DropArea needs a GameDragArea around it');
  const styles = useStyles(makeStyles);
  // The other shelves light up. In its own only the place matters.
  const isOver = useSyncExternalStore(dragger.subscribe, () => {
    const { held, over } = dragger.get();
    return over?.shelf === shelf && held?.from !== shelf;
  });
  const view = useCallback(
    (next: ViewInstance | null) => dragger.addArea(shelf, part, next),
    [dragger, shelf, part],
  );
  return (
    <View ref={view} collapsable={false}>
      {children}
      {isOver && (
        <View
          testID="drop-shelf"
          pointerEvents="none"
          style={[styles.over, part === 'head' ? styles.overHead : styles.overRow]}
        />
      )}
    </View>
  );
}

/** Lets a shelf that scrolls sideways do so while a game is held near its end. */
export function useShelfScroll(shelf: ShelfId, scrollBy: (distance: number) => void) {
  const dragger = use(DraggerContext);
  useEffect(() => {
    dragger?.addShelf(shelf, scrollBy);
    return () => dragger?.addShelf(shelf, null);
  });
  return useSyncExternalStore(
    dragger?.subscribe ?? (() => () => undefined),
    () => dragger?.get().held !== null && dragger !== null,
  );
}

const leaveMs = 140;

/** What follows the finger. */
function Ghosts({ dragger, page }: { dragger: GameDragger; page: ViewInstance | null }) {
  const held = useSyncExternalStore(dragger.subscribe, () => {
    const now = dragger.get();
    return now.isLanding ? null : now.held;
  });
  const [shown, setShown] = useState(held);
  if (held && held !== shown) setShown(held);
  useEffect(() => {
    if (held || !shown) return;
    const timer = setTimeout(() => setShown(null), isStill() ? 0 : leaveMs);
    return () => clearTimeout(timer);
  }, [held, shown]);
  if (!shown?.rect) return null;
  return (
    <Ghost
      key={`${shown.from}/${shown.game.id}`}
      game={shown.game}
      rect={shown.rect}
      corner={rectOf(page)}
      offset={dragger.offset}
      isLeaving={held === null}
    />
  );
}

type GhostProps = {
  game: Game;
  rect: Rect;
  corner: Rect | null;
  offset: Animated.ValueXY;
  isLeaving: boolean;
};

function Ghost({ game, rect, corner, offset, isLeaving }: GhostProps) {
  const styles = useStyles(makeStyles);
  const { status } = useTheme();
  const size = useMovement(1);
  const there = useMovement(1);
  // A line of the list is wide and low, a cover is upright.
  const isRow = rect.width > rect.height * 1.5;
  useEffect(() => {
    if (isStill()) return size.setValue(1.08);
    Animated.spring(size, {
      toValue: isRow ? 1.03 : 1.12,
      stiffness: 320,
      damping: 16,
      mass: 1,
      useNativeDriver: true,
    }).start();
  }, [size, isRow]);
  useEffect(() => {
    if (!isLeaving) return there.setValue(1);
    Animated.timing(there, { toValue: 0, duration: leaveMs, useNativeDriver: true }).start();
  }, [isLeaving, there]);
  return (
    <Animated.View
      testID="held-game"
      pointerEvents="none"
      accessibilityElementsHidden
      aria-hidden
      style={[
        styles.ghost,
        {
          left: rect.x - (corner?.x ?? 0),
          top: rect.y - (corner?.y ?? 0),
          width: rect.width,
          transform: offset.getTranslateTransform(),
        },
      ]}>
      <Animated.View style={{ opacity: there, transform: [{ scale: size }] }}>
        {isRow ? (
          <View style={[styles.row, { height: rect.height }]}>
            <AppText bold numberOfLines={1}>
              {game.title}
            </AppText>
          </View>
        ) : (
          <View style={[styles.cover, { height: (rect.width * coverHeight) / coverWidth }]}>
            <Cover
              game={game}
              outline={game.playState === 'notStarted' ? undefined : status[game.playState].fill}
            />
          </View>
        )}
      </Animated.View>
    </Animated.View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    held: { opacity: 0.3 },
    gone: { opacity: 0 },
    over: { ...StyleSheet.absoluteFill, borderColor: colors.onBackground, borderWidth: heavyBorder },
    // Together they are one frame around the shelf.
    overHead: { left: 4, right: 4, borderBottomWidth: 0 },
    overRow: { left: 4, right: 4, borderTopWidth: 0 },
    row: {
      borderWidth,
      borderColor: colors.panelLine,
      backgroundColor: colors.surface,
      justifyContent: 'center',
      paddingHorizontal: space.md,
      boxShadow: '0 8px 16px rgba(0, 0, 0, 0.45)',
    },
    ghost: { position: 'absolute' },
    cover: { boxShadow: '0 10px 18px rgba(0, 0, 0, 0.5)' },
  });
