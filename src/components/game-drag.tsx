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

import { edgePull, type BoxSize, type Plan } from '@/domain/bookcase';
import { cardSpot, makeCardRoom, type DropSpot, type Frame, type Shift } from '@/domain/boxes';
import type { Game, PlayState } from '@/domain/game';
import type { Pose } from '@/domain/shelf';
import { buzz, isStill } from '@/state/feel';
import { play } from '@/state/sounds';
import { heavyBorder, useStyles, useTheme, type Theme } from '@/theme';

import type { BoxLooks } from './bookcase/box';
import { HeldBox } from './bookcase/moving-box';
import { Cover } from './cover';
import { coverHeight, coverWidth } from './cover-scenes';
import { MakesRoom, stayMs } from './feel';
import { Ghost, GhostLine, useLeaving } from './ghost';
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
/** How a game looks when it is lifted from a shelf of the bookcase. */
export type HeldLooks = { looks: BoxLooks; size: BoxSize; pose: Pose };
type Held = { game: Game; from: ShelfId; rect: Rect | null; box: HeldLooks | null };

/** A shelf of the bookcase, which knows where its games go better than a row of covers does. */
export type ShelfPlanner = {
  /** What a drop with the middle of the box there would do. */
  plan: (held: Game, pose: Pose, at: Point) => Plan;
  /** How the others close up without it. */
  leave: (id: string) => Record<string, Shift>;
  /** The middle of a box in that place, in the window. */
  spotOf: (seat: Plan['seat'], pose: Pose) => Point | null;
  /** It landed there, so the others can feel it. */
  onLand: (x: number) => void;
};

type State = {
  held: Held | null;
  /** The finger has moved since, so it is being dragged. */
  isMoving: boolean;
  over: { shelf: ShelfId; spot: DropSpot | null; seat?: Plan['seat'] } | null;
  /** How far games move to open a gap, by shelf and ID. */
  room: Record<string, Shift>;
  /** Dropped, and waiting for the shelves to be drawn with it in its new place. */
  isLanding: boolean;
  /** Let go from the bookcase, and on its way to a place on this shelf. */
  flight: { shelf: ShelfId; to: Point; waits: boolean; isHome: boolean } | null;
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
  /** Whether a dropped game is on that shelf by now. */
  isThere?: (game: Game, shelf: ShelfId) => boolean;
  /** Where the shelves are cut off at the top, in the window. */
  top?: () => number | null;
};

const nothing: State = { held: null, isMoving: false, over: null, room: {}, isLanding: false, flight: null };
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
/** With the time a box takes to land. */
const longestFlight = 2500;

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
  private planners = new Map<ShelfId, ShelfPlanner>();
  /** Where the shelf was that a game was put on, so the page can keep it there. */
  private kept: { shelf: ShelfId; y: number } | null = null;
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

  addPlanner(shelf: ShelfId, planner: ShelfPlanner | null) {
    if (planner) this.planners.set(shelf, planner);
    else this.planners.delete(shelf);
  }

  lift(game: Game, from: ShelfId, box: HeldLooks | null = null) {
    buzz('hold');
    play('lift');
    this.stop();
    this.start = this.finger;
    this.offset.setValue({ x: 0, y: 0 });
    this.set({
      ...nothing,
      held: { game, from, rect: rectOf(this.cards.get(`${from}/${game.id}`)?.view), box },
    });
    this.stay = setTimeout(() => this.keepHolding(), stayMs);
  }
  private keepHolding() {
    const { held } = this.state;
    if (held?.box) this.fly(held.from, null, false);
    else this.stop();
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
    const { from, to } = drop;
    const y = from === to ? null : this.rowStart(to);
    this.kept = y === null ? null : { shelf: to, y };
    this.host?.onDrop(drop);
  }
  /** Where the games of a shelf begin. An empty one is only a heading, with room for them under it. */
  private rowStart(shelf: ShelfId): number | null {
    const row = rectOf(this.areas.get(`row/${shelf}`)?.view);
    if (row) return row.y;
    const head = rectOf(this.areas.get(`head/${shelf}`)?.view);
    return head && head.y + head.height;
  }
  /** Taking the last game off a shelf takes the shelf away too, and everything under it would jump up. */
  private keepPlace() {
    const { kept } = this;
    this.kept = null;
    const now = kept && this.rowStart(kept.shelf);
    if (kept && now !== null && Math.abs(now - kept.y) > 1) this.host?.scrollBy(now - kept.y);
  }
  release = () => {
    const { held, isMoving, over } = this.state;
    if (!held || this.state.isLanding) return;
    if (!isMoving) return this.keepHolding();
    if (this.bin.drop()) return this.land();
    if (held.box) return this.letGo(held, over);
    const moves = over && (over.shelf !== held.from || Object.keys(this.state.room).length > 0);
    if (moves) this.land();
    else this.stop();
    if (!over) return;
    buzz('tick');
    play('drop');
    this.drop({ game: held.game, from: held.from, to: over.shelf, spot: over.spot });
  };
  private letGo(held: Held, over: State['over']) {
    const moves = over && (over.shelf !== held.from || Object.keys(this.state.room).length > 0);
    if (!moves) return this.fly(held.from, null, false);
    this.fly(over.shelf, over.seat ?? null, true);
    this.drop({ game: held.game, from: held.from, to: over.shelf, spot: over.spot });
  }
  /** Lets a box go on to its place, or back to its own without a seat. */
  private fly(shelf: ShelfId, seat: Plan['seat'] | null, waits: boolean) {
    const { held } = this.state;
    const pose = held?.box?.pose ?? 'cover';
    // Asked again, because the page may have moved since.
    const rect = held && (rectOf(this.cards.get(`${held.from}/${held.game.id}`)?.view) ?? held.rect);
    const own = rect && { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    const to = seat ? (this.planners.get(shelf)?.spotOf(seat, pose) ?? null) : waits ? null : own;
    // On a shut shelf there is no place to land on, so it fades there.
    if (!to || isStill()) {
      if (!waits) return this.stop();
      buzz('tick');
      play('drop');
      return this.land();
    }
    clearTimeout(this.stay);
    clearInterval(this.ticking);
    this.bin.close();
    this.set({ ...this.state, isLanding: true, flight: { shelf, to, waits, isHome: false } });
    this.landing = setTimeout(this.stop, longestFlight);
  }
  /** The box stands in its place. It stays there until the shelf has it too. */
  arrive = () => {
    const { flight } = this.state;
    if (!flight || flight.isHome) return;
    buzz('tick');
    play('drop');
    this.planners.get(flight.shelf)?.onLand(flight.to.x);
    if (!flight.waits) return this.stop();
    this.set({ ...this.state, flight: { ...flight, isHome: true } });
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
  settle(isThere: Host['isThere']) {
    const { flight, held, isLanding } = this.state;
    if (!isLanding) return;
    // Its new place and its new play state are saved one after the other.
    if (held && flight?.waits && isThere?.(held.game, flight.shelf) === false) return;
    this.keepPlace();
    if (!flight || flight.isHome) return this.stop();
    // The others are in their new places, and it is still on its way.
    if (flight.waits) this.set({ ...nothing, held, isLanding, flight: { ...flight, waits: false } });
  }

  /** The middle of the box in the hand. */
  private middle(rect: Rect): Point {
    return {
      x: rect.x + rect.width / 2 + this.finger.x - this.start.x,
      y: rect.y + rect.height / 2 + this.finger.y - this.start.y,
    };
  }
  /** How fast the page goes along. A box has to touch the edge first, as an icon does on the Home Screen. */
  private pull(): number {
    const window = Dimensions.get('window');
    const { held } = this.state;
    if (held?.box && held.rect) {
      const { y } = this.middle(held.rect);
      const half = held.box.size.height / 2;
      const page = { top: this.host?.top?.() ?? near.top, bottom: window.height - near.bottom / 2 };
      const pull = edgePull({ start: y - half, end: y + half }, { start: page.top, end: page.bottom });
      // One that was picked up there first has to go further out.
      const went = this.finger.y - this.start.y;
      return pull < 0 === went < 0 && Math.abs(went) > meant ? pull : 0;
    }
    const isUp = this.finger.y < Math.min(near.top, this.start.y - meant);
    const isDown = this.finger.y > Math.max(window.height - near.bottom, this.start.y + meant);
    return isUp ? -scrollStep : isDown ? scrollStep : 0;
  }

  /** The same to the sides, for the shelf under it. */
  private pullAcross(row: Rect): number {
    const { held } = this.state;
    if (held?.box && held.rect) {
      const { x } = this.middle(held.rect);
      const half = held.rect.width / 2;
      const pull = edgePull({ start: x - half, end: x + half }, { start: row.x, end: row.x + row.width });
      const went = this.finger.x - this.start.x;
      return pull < 0 === went < 0 && Math.abs(went) > meant ? pull : 0;
    }
    const { x } = this.finger;
    return x < row.x + near.side ? -scrollStep : x > row.x + row.width - near.side ? scrollStep : 0;
  }
  /** A gap opened, or closed again. */
  private slide() {
    buzz('pick');
    play('slide');
  }

  private tick() {
    if (this.bin.get().isOver) return;
    const { y } = this.finger;
    const down = this.pull();
    if (down) this.host?.scrollBy(down);
    const { over } = this.state;
    const row = over && rectOf(this.areas.get(`row/${over.shelf}`)?.view);
    if (row && y >= row.y && y <= row.y + row.height) {
      const across = this.pullAcross(row);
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
    if (held.box && held.rect) return this.lookInBookcase(held, held.box.pose, held.rect);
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
    if (Object.keys(room).length > 0 || Object.keys(this.state.room).length > 0) this.slide();
    this.set({ ...this.state, over: { shelf, spot }, room });
  }

  /** Goes by the middle of the box and not by the finger, because that is what one looks at. */
  private lookInBookcase({ game, from }: Held, pose: Pose, rect: Rect) {
    const at = this.middle(rect);
    const shelf = this.shelfAt(at.y);
    if (!shelf) return;
    const plan = this.planners.get(shelf)?.plan(game, pose, at);
    const { over } = this.state;
    const isSame =
      over?.shelf === shelf && over.seat?.x === plan?.seat.x && over.seat?.level === plan?.seat.level;
    if (isSame) return;
    const room: State['room'] = {};
    const add = (name: ShelfId, shifts: Record<string, Shift>) => {
      for (const [id, shift] of Object.entries(shifts)) room[`${name}/${id}`] = shift;
    };
    if (plan) add(shelf, plan.shifts);
    if (shelf !== from) add(from, this.planners.get(from)?.leave(game.id) ?? {});
    if (Object.keys(room).length > 0 || Object.keys(this.state.room).length > 0) this.slide();
    this.set({ ...this.state, over: { shelf, spot: plan?.spot ?? null, seat: plan?.seat }, room });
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => dragger.settle(host.isThere), [dragger, order]);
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
  /** How it looks in the hand, for a game in the bookcase. */
  box?: HeldLooks;
  children: (hold: () => void, moves: { label: string; onPress: () => void }[]) => ReactNode;
};

/** The place of one game on a shelf. */
export function GameSpot({ game, shelf, among, style, box, children }: SpotProps) {
  const dragger = use(DraggerContext);
  if (!dragger) throw new Error('GameSpot needs a GameDragArea around it');
  const { id } = game;
  const styles = useStyles(makeStyles);
  const isHeld = useSyncExternalStore(dragger.subscribe, () => {
    const { held } = dragger.get();
    return held?.game.id === id && held.from === shelf;
  });
  // A box from the bookcase is only in the hand, or on its way to its place.
  const isAway = useSyncExternalStore(dragger.subscribe, () => {
    const { held, flight } = dragger.get();
    if (!held?.box || held.game.id !== id) return false;
    return flight ? flight.shelf === shelf || (flight.waits && held.from === shelf) : held.from === shelf;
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
      style={[style, isHeld && !box && styles.held, (isGone || isAway) && styles.gone]}>
      <MakesRoom isOn={isMoving} by={by}>
        {children(
          () => dragger.lift(game, shelf, box),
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
  isPlain,
  children,
}: PropsWithChildren<{
  shelf: ShelfId;
  part: 'head' | 'row';
  /** Its games make room, which says enough. */
  isPlain?: boolean;
}>) {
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
      {isOver && !isPlain && (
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

/** For a shelf of the bookcase, which plans where its games go. */
export function useShelfPlanner(shelf: ShelfId, planner: ShelfPlanner) {
  const dragger = use(DraggerContext);
  useEffect(() => {
    dragger?.addPlanner(shelf, planner);
    return () => dragger?.addPlanner(shelf, null);
  });
  /** Whether a dropped game is about to show in its new place. Then nothing slides there by itself. */
  return () => dragger?.get().isLanding ?? false;
}

/** What follows the finger. */
function Ghosts({ dragger, page }: { dragger: GameDragger; page: ViewInstance | null }) {
  const held = useSyncExternalStore(dragger.subscribe, () => {
    const now = dragger.get();
    return now.isLanding ? null : now.held;
  });
  const box = useSyncExternalStore(dragger.subscribe, () => dragger.get().held);
  const shown = useLeaving(held?.box ? null : held);
  if (box?.box) return <BoxInHand key={box.game.id} dragger={dragger} held={box} box={box.box} page={page} />;
  if (!shown?.rect) return null;
  const { game, from, rect } = shown;
  return (
    <Ghost
      key={`${from}/${game.id}`}
      testID="held-game"
      rect={rect}
      page={page}
      offset={dragger.offset}
      isLeaving={held === null}
      // A line of the list is wide and low, a cover is upright.
      grows={isLine(rect) ? 1.03 : 1.12}>
      <HeldGame game={game} rect={rect} />
    </Ghost>
  );
}

function BoxInHand({
  dragger,
  held: { rect },
  box: { looks, size, pose },
  page,
}: {
  dragger: GameDragger;
  held: Held;
  box: HeldLooks;
  page: ViewInstance | null;
}) {
  const flight = useSyncExternalStore(dragger.subscribe, () => dragger.get().flight);
  const isLanding = useSyncExternalStore(dragger.subscribe, () => dragger.get().isLanding);
  // The page itself stays where it is while something on it is dragged.
  const [corner] = useState(() => rectOf(page) ?? { x: 0, y: 0 });
  if (!rect) return null;
  return (
    <HeldBox
      looks={looks}
      size={size}
      pose={pose}
      start={{ x: rect.x + rect.width / 2 - corner.x, y: rect.y + rect.height / 2 - corner.y }}
      offset={dragger.offset}
      home={flight && { x: flight.to.x - corner.x, y: flight.to.y - corner.y }}
      isLeaving={isLanding && !flight}
      onHome={dragger.arrive}
    />
  );
}

const isLine = ({ width, height }: Rect) => width > height * 1.5;

function HeldGame({ game, rect }: { game: Game; rect: Rect }) {
  const styles = useStyles(makeStyles);
  const { status } = useTheme();
  return isLine(rect) ? (
    <GhostLine label={game.title} height={rect.height} bold />
  ) : (
    <View style={[styles.cover, { height: (rect.width * coverHeight) / coverWidth }]}>
      <Cover
        game={game}
        outline={game.playState === 'notStarted' ? undefined : status[game.playState].fill}
      />
    </View>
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
    cover: { boxShadow: '0 10px 18px rgba(0, 0, 0, 0.5)' },
  });
