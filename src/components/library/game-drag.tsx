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
  Easing,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';

import { edgePull, landingForce, roomOf, turned, type BoxSize, type Plan, type Seat } from '@/domain/shelves/bookcase';
import { cardSpot, makeCardRoom, type DropSpot, type Frame, type Shift } from '@/domain/basics/boxes';
import { playStates, type Game, type PlayState } from '@/domain/games/game';
import type { Pose } from '@/domain/shelves/shelf';
import { buzz, isStill } from '@/state/feel';
import { play } from '@/state/sounds';
import { heavyBorder, useStyles, useTheme, type Theme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import type { BoxLooks } from '@/components/bookcase/box';
import { HeldBox } from '@/components/bookcase/moving-box';
import { Cover } from '@/components/pictures/cover';
import { coverHeight, coverWidth } from '@/components/pictures/cover-scenes';
import { MakesRoom, stayMs } from '@/components/touch/feel';
import { Ghost, GhostLine, useLeaving } from '@/components/touch/ghost';
import { rectOf, type Rect } from '@/components/ui/rect';
import { TabGlyph } from '@/components/tabs/tab-box';
import { Bin, TrashBin, type Binning } from '@/components/touch/trash-bin';
import { useBeforeUndo } from '@/components/ui/undo';

/** A play state, the line of games to play next, every game together, or the stand of the one that is played. */
export type ShelfId = PlayState | 'upNext' | 'all' | 'stand';

export type GameDrop = {
  game: Game;
  from: ShelfId;
  to: ShelfId;
  /** Next to which game, by its ID. */
  spot: DropSpot | null;
  /** Lying games: beside the stack there, instead of on it. */
  apart?: boolean;
  /** It was turned in the hand, and stands like that now. */
  pose?: Pose;
};
/** The same for several, in the order they will stand in. */
export type ManyDrop = Omit<GameDrop, 'game' | 'from'> & { games: Game[]; from: ShelfId };

type Point = { x: number; y: number };
/** How a game looks when it is lifted from a shelf of the bookcase. */
export type HeldLooks = {
  looks: BoxLooks;
  size: BoxSize;
  pose: Pose;
  /** Lies beside the stack before it. */
  apart?: boolean;
};
type Lifted = { game: Game; from: ShelfId; rect: Rect | null; box: HeldLooks | null };
type Held = Lifted & {
  /** The other selected games that are drawn behind it. More of them can come along than one sees. */
  mates: Lifted[];
  /** Everything that comes along, in the order it will stand in. */
  all: { game: Game; from: ShelfId }[];
  /** After a hold it pops off its shelf. A selected game comes along at once. */
  pops: boolean;
};
/** How many are drawn behind the held one. */
const mostMates = 5;
/** Let go sooner than this without moving, it was only a slow tap. */
const slowTapMs = 340;
/** A finger on a selected game moved this far means to drag it. */
const dragsAt = 6;

/** A shelf of the bookcase, which knows where its games go better than a row of covers does. */
export type ShelfPlanner = {
  /** What a drop with the middle of the held box there would do. `pose` is for each of them. */
  plan: (held: Game[], poses: Pose[], at: Point) => Plan;
  /** How the others close up without them. */
  leave: (ids: string[]) => Record<string, Shift>;
  /** How a game stands there. */
  poseOf: (id: string) => Pose;
  /** Scrolls until that game is in sight. */
  show: (id: string) => void;
  /** Picked up there, so the ones beside it can feel it. */
  onLift: (x: number) => void;
  /** Keeps the shelf from scrolling, before the finger has moved. */
  still: (on: boolean) => void;
  /** The middle of a box in that place, in the window. */
  spotOf: (seat: Seat, pose: Pose, size?: BoxSize) => Point | null;
  /** It landed there, so the others can feel it. `force` is about 1, and more when it was let go in a hurry. */
  onLand: (x: number, id: string, force: number) => void;
};

type State = {
  held: Held | null;
  /** The finger has moved since, so it is being dragged. */
  isMoving: boolean;
  over: { shelf: ShelfId; spot: DropSpot | null; plan?: Plan } | null;
  /** Another shelf, which takes it once it was held there a moment. Let go before that, it goes back. */
  waits: ShelfId | null;
  /** Over the name of another bookcase. Once it was held there a moment it `takes` the game, which also stays where it is. */
  named: { id: string; label: string; isIn: boolean; takes: boolean } | null;
  /** Close to the little console, which hangs under the names of the bookcases. */
  isNearMini: boolean;
  /** How far games move to open a gap, by shelf and ID. */
  room: Record<string, Shift>;
  /** Dropped, and waiting for the shelves to be drawn with it in its new place. */
  isLanding: boolean;
  /** Let go from the bookcase, and on its way to a place on this shelf. */
  flight: { shelf: ShelfId; to: Record<string, Point>; waits: boolean; isHome: boolean } | null;
  /** On its way down into the bin. */
  falls: Point | null;
  /** Going back to other shelves by themselves, after Undo. */
  trips: Trip[];
};
/** `at` is where it was in the window, and `to` the middle of where it stands now. */
type Trip = { id: string; shelf: ShelfId; box: HeldLooks; at: Rect; to: Point };

type Host = {
  onDrop: (drop: GameDrop) => void;
  onDropMany?: (drop: ManyDrop) => void;
  /** Let go over another shelf before that took it. */
  onMissed?: (drop: GameDrop) => void;
  /** What the name of a bookcase can do with these games, and whether it has all of them already. Null for one that takes none. */
  nameFor?: (games: Game[], id: string) => { label: string; isIn: boolean } | null;
  /** Dropped on that name. They belong there too from then on. */
  onNamed?: (games: Game[], id: string) => void;
  /** Held, and never moved. */
  onStay: (game: Game) => void;
  /** Whether a game gets a place between the others there. */
  canPlace: (from: ShelfId, to: ShelfId) => boolean;
  scrollBy: (distance: number) => void;
  /** What the trash bin does with a game from that shelf. */
  toBin: (game: Game, from: ShelfId) => Binning;
  manyToBin?: (games: Game[], from: ShelfId) => Binning;
  /** Keeps the page from scrolling, before the finger has moved. */
  still?: (on: boolean) => void;
  /** Whether a dropped game is on that shelf by now. */
  isThere?: (game: Game, shelf: ShelfId) => boolean;
  /** Where the shelves are cut off at the top, in the window. */
  top?: () => number | null;
};

const nothing: State = { held: null, isMoving: false, over: null, waits: null, named: null, isNearMini: false, room: {}, isLanding: false, flight: null, falls: null, trips: [] };
/** Once for each picture on the screen, or what scrolls would stutter. */
const tickMs = 16;
/** The speeds here are in points for each of these. */
const stepMs = 33;
/** Something that starts to scroll takes about this long to get up to speed. */
const speedsUpMs = 90;
/** A shelf that slides faster than this opens a gap only now and then, or they would all flicker past. */
const fast = 4;
const gapMs = 120;
/** A gap or another shelf has to be meant by this much, so a finger on the line between two never makes them jump. */
const sticky = 7;
/** A finger that has moved this far, and still moves, is about to swipe. */
const swipes = 4;
const swipeMs = 90;
/** A finger that holds still moves this much anyway. */
const steady = 8;
const scrollStep = 14;
/** The names of the bookcases go by slowly enough to read them. */
const nameStep = 8;
/** A finger that hasn't moved for this long is at rest. */
const restsMs = 90;
/** Another shelf takes a box only after this long, or it would land on some shelf by accident. */
export const takesMs = 400;
/** The little console draws a box in from here. */
const miniReach = { over: 16, near: 60 };
/** Close to an edge things start to scroll. The heading of the page takes up more at the top. */
const near = { top: 150, bottom: 80, side: 44 };
/** Something held there already has to be moved this much further first. */
const meant = 24;
/** Saving never takes this long, unless it fails. */
const longestSave = 500;
/** With the time a box takes to land. */
const longestFlight = 2500;
/** A box hops, and drops into the bin. */
const fallMs = 330;
/** Taking something back is saved within this time, and its game has traveled in the next. */
const takesBackMs = 1500;
const longestTrip = 1200;
const looksAgainMs = 80;

const middleOf = ({ x, y, width, height }: Rect): Point => ({ x: x + width / 2, y: y + height / 2 });

/** Where the finger is. */
export const where = ({ nativeEvent }: GestureResponderEvent): Point => {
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
  /** How the boxes on the shelves look, for the ones that come along with another. */
  private boxes = new Map<string, Omit<Lifted, 'rect'>>();
  /** The ones that are held up close, which aren't on their shelves then. */
  private near = new Set<string>();
  private page: ViewInstance | null = null;
  private landed = new Set<string>();
  /** Where every box was right before Undo. */
  private before: { places: Map<string, { id: string; at: Rect; box: HeldLooks }>; time: number } | null = null;
  private traveling: ReturnType<typeof setInterval> | undefined;
  private touched = 0;
  private down: Point = { x: 0, y: 0 };
  private brief: (() => void) | undefined;
  private rested: (() => void) | undefined;
  /** The last touch dragged something, so it is no tap. */
  wasDrag = false;
  private areas = new Map<string, { shelf: ShelfId; view: ViewInstance }>();
  private names = new Map<string, ViewInstance>();
  /** The row they are in. It slides, and says whether there was more of it. */
  private namesRow: { view: () => ViewInstance | null; slide: (distance: number) => boolean } | null = null;
  private shelves = new Map<ShelfId, (distance: number) => void>();
  private planners = new Map<ShelfId, ShelfPlanner>();
  /** Where the shelf was that a game was put on, so the page can keep it there. */
  private kept: { shelf: ShelfId; y: number } | null = null;
  private finger: Point = { x: 0, y: 0 };
  private start: Point = { x: 0, y: 0 };
  /** Whether the held box has been away from the edges since it was picked up. */
  private left = { x: false, y: false };
  private speed = { x: 0, y: 0 };
  /** How fast the finger went lately, in points a second, and when that was. */
  private hurry = { speed: 0, at: 0 };
  private force = 1;
  private ticked = 0;
  private gapAt = 0;
  /** A hold that waits until the finger is still. */
  private waiting: { timer: ReturnType<typeof setTimeout>; onBrief?: () => void } | null = null;
  private taking: ReturnType<typeof setTimeout> | undefined;
  /** The shelf that it was held over long enough. */
  private taken: ShelfId | null = null;
  private wasTurned = false;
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
  addBox(key: string, box: Omit<Lifted, 'rect'> | null) {
    if (box) this.boxes.set(key, box);
    else this.boxes.delete(key);
  }
  /** Where a game is on the screen. Null when its shelf is shut or it isn't drawn. */
  placeOf = (shelf: ShelfId, id: string): Rect | null => rectOf(this.cards.get(`${shelf}/${id}`)?.view);
  /** The page that everything is on. */
  standOn(page: ViewInstance | null) {
    this.page = page;
  }
  show = (shelf: ShelfId, id: string) => this.planners.get(shelf)?.show(id);
  poseOn = (shelf: ShelfId, id: string) => this.planners.get(shelf)?.poseOf(id);
  pageRect = (): Rect | null => rectOf(this.page);
  isNear = (shelf: ShelfId, id: string) => this.near.has(`${shelf}/${id}`);
  hold(shelf: ShelfId, id: string, isOut: boolean) {
    if (isOut) this.near.add(`${shelf}/${id}`);
    else this.near.delete(`${shelf}/${id}`);
    this.set({ ...this.state });
  }
  /** Where the last touch on a game was. */
  tapped = (): Point => this.down;
  /** A finger is on a game. */
  isTouched = false;
  /** The ones beside a game rock when it is taken off its shelf or put back. */
  rock(shelf: ShelfId, x: number, id: string | null) {
    const planner = this.planners.get(shelf);
    if (id) planner?.onLand(x, id, 1);
    else planner?.onLift(x);
  }
  /** The name of a bookcase, in the row on top. */
  addName(id: string, view: ViewInstance | null) {
    if (view) this.names.set(id, view);
    else this.names.delete(id);
  }
  addNamesRow(row: GameDragger['namesRow']) {
    this.namesRow = row;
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

  /**
   * `among` are the selected games, with this one, in the order they will stand in. `onBrief` is for a
   * hold that was only a slow tap, and `onRest` for a box that was held and let go without moving it.
   */
  lift(
    game: Game,
    from: ShelfId,
    box: HeldLooks | null = null,
    { among, onBrief, onRest, pops = true }: { among?: Game[]; onBrief?: () => void; onRest?: () => void; pops?: boolean } = {},
  ) {
    buzz('hold');
    play('lift');
    this.stop();
    this.left = { x: false, y: false };
    this.speed = { x: 0, y: 0 };
    this.start = pops ? this.finger : this.down;
    this.offset.setValue({ x: this.finger.x - this.start.x, y: this.finger.y - this.start.y });
    const rect = this.placeOf(from, game.id);
    const all = (among ?? [game]).map((one) => ({
      game: one,
      // From the same shelf when they stand there too, such as in Up next.
      from: one.id === game.id || this.boxes.has(`${from}/${one.id}`) ? from : one.playState,
    }));
    const mates = all.flatMap(({ game: mate, from: shelf }) => {
      const known = mate.id !== game.id && this.boxes.get(`${shelf}/${mate.id}`);
      return known ? [{ ...known, rect: this.placeOf(shelf, mate.id) }] : [];
    });
    this.brief = onBrief;
    this.rested = onRest;
    this.landed.clear();
    clearTimeout(this.taking);
    this.taken = null;
    this.wasTurned = false;
    this.endTrips();
    this.set({ ...nothing, held: { game, from, rect, box, all, mates: mates.slice(0, mostMates), pops } });
    if (box && rect) this.planners.get(from)?.onLift(rect.x + rect.width / 2);
    // A box in the hand stays there. Its menu is on its back.
    if (!box) this.stay = setTimeout(() => this.keepHolding(), stayMs);
  }
  /** With a tap of another finger, while it is carried: its cover, its spine, and lying down. */
  turnHeld = () => {
    const { held, isLanding } = this.state;
    if (!held?.box || held.all.length > 1 || isLanding) return;
    buzz('pick');
    play('turn');
    this.wasTurned = true;
    this.set({ ...this.state, held: { ...held, box: { ...held.box, pose: turned[held.box.pose], apart: false } } });
    this.look(true);
  };
  private keepHolding() {
    const { held } = this.state;
    this.stop();
    if (held) this.host?.onStay(held.game);
  }
  touch = (event: GestureResponderEvent) => {
    this.finger = where(event);
    this.down = this.finger;
    this.touched = Date.now();
    this.wasDrag = false;
    this.isTouched = true;
    this.forget();
  };
  private forget() {
    clearTimeout(this.waiting?.timer);
    this.waiting = null;
  }
  /** Picks up once the finger is still. One that is slowly beginning to swipe would take the game along instead. */
  whenStill(pickUp: () => void, onBrief?: () => void, from = this.down) {
    this.forget();
    const at = this.finger;
    if (Math.hypot(at.x - from.x, at.y - from.y) < swipes) return pickUp();
    this.waiting = { timer: setTimeout(() => this.whenStill(pickUp, onBrief, at), swipeMs), onBrief };
  }
  /** Before a finger on a selected game moves, or iOS would take the touch to scroll with it. */
  still(shelf: ShelfId, on: boolean) {
    this.host?.still?.(on);
    this.planners.get(shelf)?.still(on);
  }
  /** Whether a finger on a selected game has begun to drag it. */
  begins = (event: GestureResponderEvent) => {
    if (this.state.held) return false;
    this.finger = where(event);
    return Math.hypot(this.finger.x - this.down.x, this.finger.y - this.down.y) > dragsAt;
  };
  move = (event: GestureResponderEvent) => {
    const was = this.finger;
    this.finger = where(event);
    const now = Date.now();
    const ms = Math.max(4, now - this.hurry.at);
    const speed = (Math.hypot(this.finger.x - was.x, this.finger.y - was.y) / ms) * 1000;
    this.hurry = { speed: ms > restsMs ? 0 : this.hurry.speed * 0.6 + speed * 0.4, at: now };
    if (!this.state.held || this.state.isLanding) return;
    const by = { x: this.finger.x - this.start.x, y: this.finger.y - this.start.y };
    if (!this.state.isMoving) {
      if (Math.max(Math.abs(by.x), Math.abs(by.y)) < steady) return;
      clearTimeout(this.stay);
      this.wasDrag = true;
      this.set({ ...this.state, isMoving: true });
      this.ticked = Date.now();
      this.ticking = setInterval(() => this.tick(), tickMs);
    }
    this.offset.setValue(by);
    const { held } = this.state;
    this.bin.follow(this.finger, this.binning(held));
    this.look();
  };
  toBin = (game: Game, from: ShelfId) => this.host?.toBin(game, from) ?? null;
  private binning({ game, from, all }: Held) {
    const many = all.length > 1 && this.host?.manyToBin;
    return (many ? many(all.map((one) => one.game), from) : this.host?.toBin(game, from)) ?? null;
  }
  /** Also without a finger, from an action for VoiceOver. */
  drop(drop: GameDrop) {
    this.watchPlace(drop);
    this.host?.onDrop(drop);
  }
  private watchPlace({ from, to }: { from: ShelfId; to: ShelfId }) {
    const y = from === to ? null : this.rowStart(to);
    this.kept = y === null ? null : { shelf: to, y };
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
    const { waiting } = this;
    this.isTouched = false;
    this.forget();
    if (waiting && Date.now() - this.touched < slowTapMs) return waiting.onBrief?.();
    // While a shelf slides the gap can be a little behind the box.
    if (this.state.held?.box && this.state.isMoving && !this.state.isLanding) this.look(true);
    const { held, isMoving, over } = this.state;
    if (!held || this.state.isLanding) return;
    if (!isMoving) {
      if (!held.box) return this.keepHolding();
      const isBrief = Date.now() - this.touched < slowTapMs;
      if (!isBrief || !this.brief) {
        this.fly(held.from, null, false);
        return this.rested?.();
      }
      this.stop();
      return this.brief();
    }
    const falls = this.bin.get().isOver ? this.bin.middle() : null;
    if (falls && held.box && !isStill()) {
      clearInterval(this.ticking);
      this.set({ ...this.state, isLanding: true, falls });
      this.landing = setTimeout(this.stop, fallMs);
      this.bin.drop();
      return;
    }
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
    const { all, game, from } = held;
    const { waits, named } = this.state;
    if (named) {
      this.fly(from, null, false);
      if (named.takes) this.host?.onNamed?.(all.map((one) => one.game), named.id);
      return;
    }
    if (waits) {
      this.fly(from, null, false);
      if (all.length === 1) this.host?.onMissed?.({ game, from, to: waits, spot: null, pose: held.box?.pose });
      return;
    }
    const wasApart = held.box?.apart ?? false;
    const apart = over?.plan?.apart ?? false;
    const moves =
      over &&
      (all.some((one) => one.from !== over.shelf) ||
        Object.keys(this.state.room).length > 0 ||
        (all.length === 1 && (apart !== wasApart || this.wasTurned)));
    if (!moves) return this.fly(from, null, false);
    const drop = { to: over.shelf, spot: over.spot, apart };
    // A copy of the one on the stand is on its own shelf, so the shelves may stay as they are.
    const isThere = over.shelf !== from && all.length === 1 && this.host?.isThere?.(game, over.shelf) === true;
    this.fly(over.shelf, over.plan ?? null, !isThere);
    if (all.length === 1) return this.drop({ ...drop, game, from, ...(this.wasTurned && { pose: held.box?.pose }) });
    this.watchPlace({ from: from === over.shelf ? all.find((one) => one.from !== from)?.from ?? from : from, to: over.shelf });
    this.host?.onDropMany?.({ ...drop, games: all.map((one) => one.game), from });
  }
  /** Lets the boxes go on to their places, or back to their own without a plan. */
  private fly(shelf: ShelfId, plan: Plan | null, waits: boolean) {
    const { held } = this.state;
    const to: Record<string, Point> = {};
    this.force = 1;
    for (const one of held ? [held, ...held.mates] : []) {
      const { id } = one.game;
      const seat = held && plan?.seats[held.all.findIndex(({ game }) => game.id === id)];
      // Asked again, because the page may have moved since.
      const rect = this.placeOf(one.from, id) ?? one.rect;
      const own = rect && { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      const place = seat ? this.planners.get(shelf)?.spotOf(seat, one.box?.pose ?? 'cover', one.box?.size) : waits ? null : own;
      if (place) to[id] = place;
    }
    // On a shut shelf there is no place to land on, so it fades there.
    if (!held || !to[held.game.id] || (isStill() && !waits)) {
      if (!waits) return this.stop();
      buzz('tick');
      play('drop');
      return this.land();
    }
    clearTimeout(this.stay);
    clearInterval(this.ticking);
    this.bin.close();
    const place = to[held.game.id];
    if (place && held.rect) {
      const at = this.middle(held.rect);
      const speed = Date.now() - this.hurry.at > restsMs ? 0 : this.hurry.speed;
      this.force = landingForce(speed, Math.hypot(place.x - at.x, place.y - at.y));
    }
    this.set({ ...this.state, isLanding: true, flight: { shelf, to, waits, isHome: false } });
    this.landing = setTimeout(this.stop, longestFlight);
  }
  /** A box stands in its place. It stays there until all of them do, and the shelf has them too. */
  arrive = (id: string) => {
    const { flight, held } = this.state;
    if (!flight || !held || flight.isHome || this.landed.has(id)) return;
    this.landed.add(id);
    // One for all of them.
    if (this.landed.size === 1) buzz('tick');
    play('drop');
    const x = flight.to[id]?.x;
    if (x !== undefined) this.planners.get(flight.shelf)?.onLand(x, id, this.force);
    if (Object.keys(flight.to).some((one) => !this.landed.has(one))) return;
    if (!flight.waits) return this.stop();
    this.set({ ...this.state, flight: { ...flight, isHome: true } });
  };
  private land() {
    clearInterval(this.ticking);
    this.set({ ...this.state, isLanding: true });
    this.landing = setTimeout(this.stop, longestSave);
  }
  /** The page goes away. */
  leave = () => {
    this.stop();
    this.endTrips();
  };
  stop = () => {
    this.isTouched = false;
    this.forget();
    this.bin.close();
    clearTimeout(this.taking);
    clearTimeout(this.stay);
    clearInterval(this.ticking);
    clearTimeout(this.landing);
    if (this.state.held) this.set(nothing);
  };
  /** Before Undo. Games that are on another shelf after it travel there. */
  remember = () => {
    this.before = null;
    if (isStill() || this.state.held) return;
    const places = new Map<string, { id: string; at: Rect; box: HeldLooks }>();
    for (const [key, { game, from, box }] of this.boxes) {
      const at = box && this.placeOf(from, game.id);
      if (box && at) places.set(key, { id: game.id, at, box });
    }
    this.before = { places, time: Date.now() };
  };
  private travel() {
    const { before } = this;
    if (!before) return;
    if (Date.now() - before.time > takesBackMs) return void (this.before = null);
    const trips = [...before.places].flatMap(([key, { id, at, box }]) => {
      if (this.boxes.has(key)) return [];
      const now = [...this.boxes].find(([other, one]) => one.game.id === id && !before.places.has(other))?.[1];
      const to = now && this.placeOf(now.from, id);
      if (!now?.box || !to) return [];
      before.places.delete(key);
      return [{ id, shelf: now.from, box: { ...now.box, apart: box.apart, pose: box.pose }, at, to: middleOf(to) }];
    });
    if (trips.length === 0) return;
    this.set({ ...this.state, trips: [...this.state.trips, ...trips] });
    clearInterval(this.traveling);
    const start = Date.now();
    // The shelves still make room, so where each one goes is looked at again.
    this.traveling = setInterval(() => {
      if (Date.now() - start > longestTrip + trips.length * looksAgainMs) return this.endTrips();
      this.set({
        ...this.state,
        trips: this.state.trips.map((trip) => {
          const rect = this.placeOf(trip.shelf, trip.id);
          const to = rect && middleOf(rect);
          return to && Math.hypot(to.x - trip.to.x, to.y - trip.to.y) > 0.5 ? { ...trip, to } : trip;
        }),
      });
    }, looksAgainMs);
  }
  private endTrips() {
    clearInterval(this.traveling);
    if (this.state.trips.length > 0) this.set({ ...this.state, trips: [] });
  }
  /** One that went back by itself stands in its place again. */
  comeHome = (id: string) => {
    const { trips } = this.state;
    const trip = trips.find((one) => one.id === id);
    if (!trip) return;
    if (trips.length === 1) {
      clearInterval(this.traveling);
      buzz('tick');
      play('drop');
    }
    this.set({ ...this.state, trips: trips.filter((one) => one !== trip) });
    this.planners.get(trip.shelf)?.onLand(trip.to.x, id, 0.8);
  };
  /** The shelves have changed. */
  settle(isThere: Host['isThere']) {
    this.travel();
    const { flight, held, isLanding, falls } = this.state;
    if (!isLanding) return;
    // Its shelf has closed up already, and it still has to fall into the bin.
    if (falls) return this.keepPlace();
    // Its new place and its new play state are saved one after the other.
    if (held && flight?.waits && held.all.some(({ game }) => isThere?.(game, flight.shelf) === false)) return;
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
      return this.meantBy('y', pull);
    }
    const isUp = this.finger.y < Math.min(near.top, this.start.y - meant);
    const isDown = this.finger.y > Math.max(window.height - near.bottom, this.start.y + meant);
    return isUp ? -scrollStep : isDown ? scrollStep : 0;
  }

  /** One that was picked up at an edge first has to go further out, or away from it once. After that every touch counts. */
  private meantBy(axis: 'x' | 'y', pull: number): number {
    const went = this.finger[axis] - this.start[axis];
    if (pull === 0 || (pull < 0 === went < 0 && Math.abs(went) > meant)) this.left[axis] = true;
    return this.left[axis] ? pull : 0;
  }
  /** Gets up to speed, and stops at once. How far to go now. */
  private paced(axis: 'x' | 'y', pull: number, ms: number): number {
    const was = this.speed[axis] * pull > 0 ? this.speed[axis] : 0;
    this.speed[axis] = pull === 0 ? 0 : was + (pull - was) * Math.min(1, ms / speedsUpMs);
    return (this.speed[axis] * ms) / stepMs;
  }

  /** In a corner only one of them moves: the one that already did, or else the one that is meant more. */
  private oneWay(pull: Point): Point {
    if (!pull.x || !pull.y) return pull;
    const isAcross = this.speed.x === this.speed.y ? Math.abs(pull.x) > Math.abs(pull.y) : this.speed.x !== 0;
    return isAcross ? { x: pull.x, y: 0 } : { x: 0, y: pull.y };
  }

  /** The same to the sides, for the shelf under it. */
  private pullAcross(row: Rect): number {
    const { held } = this.state;
    if (held?.box && held.rect) {
      const { x } = this.middle(held.rect);
      const half = held.rect.width / 2;
      const pull = edgePull({ start: x - half, end: x + half }, { start: row.x, end: row.x + row.width });
      return this.meantBy('x', pull);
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
    const now = Date.now();
    const ms = Math.min(50, now - this.ticked);
    this.ticked = now;
    if (this.slideNames()) return;
    // Nothing may scroll away from under a finger that has found its place.
    if (this.bin.get().isOver || this.state.named) {
      this.speed = { x: 0, y: 0 };
      this.look();
      return;
    }
    const { over, held } = this.state;
    const y = held?.box && held.rect ? this.middle(held.rect).y : this.finger.y;
    const row = over && rectOf(this.areas.get(`row/${over.shelf}`)?.view);
    const isOnRow = row && y >= row.y - sticky && y <= row.y + row.height + sticky;
    const pull = this.oneWay({ x: isOnRow ? this.pullAcross(row) : 0, y: this.pull() });
    const down = this.paced('y', pull.y, ms);
    if (down) this.host?.scrollBy(down);
    const across = this.paced('x', pull.x, ms);
    if (over && across) this.shelves.get(over.shelf)?.(across);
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
      .filter(([key, { shelf }]) => !key.startsWith('mini/') && (key.startsWith('row/') || !this.areas.has(`row/${shelf}`)))
      .flatMap(([, { shelf, view }]) => {
        const rect = rectOf(view);
        return rect ? [{ shelf, end: rect.y + rect.height }] : [];
      })
      .sort((a, b) => a.end - b.end);
    return (areas.find(({ end }) => end >= y) ?? areas.at(-1))?.shelf ?? null;
  }

  /** What is under the finger now. */
  private look(isLast = false) {
    const { held, over } = this.state;
    if (!held) return;
    if (this.bin.get().isOver) {
      this.forgetShelf();
      if (over || this.state.waits || this.state.named) this.set({ ...this.state, over: null, waits: null, named: null, room: {} });
      return;
    }
    if (held.box && held.rect) return this.lookInBookcase(held, held.rect, isLast);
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

  private forgetShelf() {
    clearTimeout(this.taking);
    this.taken = null;
  }
  /** How far the finger is from the little console. */
  private farFromMini(): number {
    const rect = rectOf(this.areas.get('mini/stand')?.view);
    if (!rect) return Infinity;
    const { x, y } = this.finger;
    return Math.hypot(
      Math.max(rect.x - x, 0, x - rect.x - rect.width),
      Math.max(rect.y - y, 0, y - rect.y - rect.height),
    );
  }
  /** Names that don't fit slide by while a box is held at an end of their row. None of them counts until it rests. */
  private slideNames(): boolean {
    const { held, named, isLanding } = this.state;
    const row = held?.box && !isLanding && !named?.takes ? rectOf(this.namesRow?.view()) : null;
    if (!row) return false;
    const { x, y } = this.finger;
    if (y < row.y || y > row.y + row.height) return false;
    const pull = x < row.x + near.side ? -nameStep : x > row.x + row.width - near.side ? nameStep : 0;
    if (!pull) return false;
    if (!this.namesRow?.slide(pull)) {
      // The last one came to rest under the finger, before the page could scroll instead.
      if (!named) this.look();
      return this.state.named !== null;
    }
    this.speed = { x: 0, y: 0 };
    if (named) {
      this.forgetShelf();
      this.set({ ...this.state, named: null });
    }
    return true;
  }
  /** The name of a bookcase under the finger. */
  private nameAt({ x, y }: Point): string | null {
    for (const [id, view] of this.names) {
      const rect = rectOf(view);
      if (rect && x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) return id;
    }
    return null;
  }
  /** Whether that shelf takes it now. Its own one always does. */
  private takes(shelf: ShelfId, { all }: Held, isLast: boolean): boolean {
    if (all.some(({ from }) => from === shelf)) {
      this.forgetShelf();
      return true;
    }
    if (this.taken === shelf) return true;
    this.taken = null;
    if (this.state.waits === shelf || isLast) return false;
    clearTimeout(this.taking);
    this.taking = setTimeout(() => {
      this.taken = shelf;
      buzz('tick');
      if (this.state.held && !this.state.isLanding) this.look();
    }, takesMs);
    return false;
  }

  /** Goes by the middle of the box and not by the finger, because that is what one looks at. */
  private lookInBookcase(held: Held, rect: Rect, isLast: boolean) {
    const { all, box } = held;
    const at = this.middle(rect);
    const { over, waits } = this.state;
    const ids = all.map(({ game }) => game.id);
    const closeUp = (shelf: ShelfId | null) => {
      const room: State['room'] = {};
      for (const from of new Set(all.map((one) => one.from)))
        if (shelf !== from)
          for (const [id, shift] of Object.entries(this.planners.get(from)?.leave(ids) ?? {})) room[`${from}/${id}`] = shift;
      return room;
    };
    const name = this.nameAt(this.finger);
    if (name !== null && name === this.state.named?.id) return;
    const named = name !== null && this.host?.nameFor?.(all.map(({ game }) => game), name);
    if (name !== null && named) {
      this.forgetShelf();
      buzz('pick');
      if (!named.isIn)
        this.taking = setTimeout(() => {
          const now = this.state.named;
          if (now?.id !== name || this.state.isLanding) return;
          buzz('tick');
          this.set({ ...this.state, named: { ...now, takes: true } });
        }, takesMs);
      // It stays where it is as well, so its shelf keeps its place open.
      return this.set({ ...this.state, over: null, waits: null, named: { ...named, id: name, takes: false }, room: {} });
    }
    if (this.state.named) {
      this.forgetShelf();
      this.set({ ...this.state, named: null });
    }
    const far = all.length > 1 ? Infinity : this.farFromMini();
    const isNearMini = far < miniReach.near;
    if (far < miniReach.over) {
      if (over?.shelf === 'stand' && !over.plan) return;
      this.forgetShelf();
      buzz('tick');
      return this.set({ ...this.state, isNearMini, over: { shelf: 'stand', spot: null }, waits: null, room: closeUp('stand') });
    }
    if (isNearMini !== this.state.isNearMini) this.set({ ...this.state, isNearMini });
    const isStillOn = over && [-sticky, sticky].some((by) => this.shelfAt(at.y + by) === over.shelf);
    const isStillWaiting = waits && [-sticky, sticky].some((by) => this.shelfAt(at.y + by) === waits);
    const shelf = isStillOn ? over.shelf : isStillWaiting ? waits : this.shelfAt(at.y);
    if (!shelf || (shelf === 'stand' && all.length > 1)) return;
    if (!this.takes(shelf, held, isLast)) {
      if (waits !== shelf) this.set({ ...this.state, over: null, waits: shelf, room: closeUp(null) });
      return;
    }
    const now = Date.now();
    if (!isLast && over?.shelf === shelf && Math.abs(this.speed.x) > fast && now - this.gapAt < gapMs) return;
    const poses = all.map(({ game, from }, at) => at === 0 && all.length === 1 && box ? box.pose : this.planners.get(from)?.poseOf(game.id) ?? box?.pose ?? 'cover');
    const planAt = (x: number) =>
      this.planners.get(shelf)?.plan(all.map(({ game }) => game), poses, { ...at, x });
    const isSame = (plan: Plan | undefined) => {
      const [was, next] = [over?.plan?.seats[0], plan?.seats[0]];
      return (
        over?.shelf === shelf &&
        was?.x === next?.x &&
        was?.level === next?.level &&
        over.spot?.id === plan?.spot?.id &&
        over.plan?.apart === plan?.apart
      );
    };
    const plan = planAt(at.x);
    if (isSame(plan) || (over?.plan && [-sticky, sticky].some((by) => isSame(planAt(at.x + by))))) return;
    this.gapAt = now;
    const room: State['room'] = {};
    const add = (name: ShelfId, shifts: Record<string, Shift>) => {
      for (const [id, shift] of Object.entries(shifts)) room[`${name}/${id}`] = shift;
    };
    if (plan) add(shelf, plan.shifts);
    Object.assign(room, closeUp(shelf));
    if (Object.keys(room).length > 0 || Object.keys(this.state.room).length > 0) this.slide();
    this.set({ ...this.state, over: { shelf, spot: plan?.spot ?? null, plan }, waits: null, room });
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
  useEffect(() => dragger.leave, [dragger]);
  useBeforeUndo(dragger.remember);
  // Before it is drawn, or the others would jump back first.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => dragger.settle(host.isThere), [dragger, order]);
  const [page, setPage] = useState<ViewInstance | null>(null);
  useLayoutEffect(() => dragger.standOn(page), [dragger, page]);
  return (
    <DraggerContext value={dragger}>
      <View
        ref={setPage}
        collapsable={false}
        // A tap of another finger turns what is carried.
        onTouchStart={({ nativeEvent }) => nativeEvent.touches.length > 1 && dragger.turnHeld()}
        style={style}>
        {children}
        <Ghosts dragger={dragger} page={page} />
        <Travelers dragger={dragger} page={page} />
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
  /** For a selected game: everything that comes along, as soon as the finger moves. */
  selected?: Game[];
  /** A hold that was only a slow tap. */
  onBrief?: () => void;
  /** After holding a box and letting go without moving it. */
  onRest?: () => void;
  /** `wasDrag` says that the touch which just ended moved it, so it was no tap. */
  children: (
    hold: () => void,
    moves: { label: string; onPress: () => void }[],
    wasDrag: () => boolean,
  ) => ReactNode;
};

/** The place of one game on a shelf. */
export function GameSpot({ game, shelf, among, style, box, selected, onBrief, onRest, children }: SpotProps) {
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
    if (dragger.isNear(shelf, id)) return true;
    const { held, flight, trips } = dragger.get();
    if (trips.some((trip) => trip.id === id && trip.shelf === shelf)) return true;
    const one = held?.box && held.all.find(({ game: mate }) => mate.id === id);
    if (!one) return false;
    return flight ? flight.shelf === shelf || (flight.waits && one.from === shelf) : one.from === shelf;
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
  // Known before the area around it asks which shelf it is on now.
  useLayoutEffect(() => {
    if (!box) return;
    const key = `${shelf}/${id}`;
    dragger.addBox(key, { game, from: shelf, box });
    return () => dragger.addBox(key, null);
  }, [dragger, shelf, id, game, box]);
  /** Another finger can come down on another game while one is carried. Only the first one counts. */
  const isMine = () => {
    const { held } = dragger.get();
    return !held || (held.game.id === id && held.from === shelf);
  };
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
      onTouchStart={(event) => {
        if (!isMine()) return;
        dragger.touch(event);
        if (selected) dragger.still(shelf, true);
      }}
      onTouchMove={(event) => {
        if (!isMine()) return;
        if (selected && dragger.begins(event)) dragger.lift(game, shelf, box, { among: selected, pops: false });
        dragger.move(event);
      }}
      onTouchEnd={() => {
        if (!isMine()) return;
        if (selected) dragger.still(shelf, false);
        dragger.release();
      }}
      onTouchCancel={() => {
        if (!isMine()) return;
        if (selected) dragger.still(shelf, false);
        dragger.stop();
      }}
      style={[style, isHeld && !box && styles.held, (isGone || isAway) && styles.gone]}>
      <MakesRoom isOn={isMoving} by={by}>
        {children(
          () => {
            const pickUp = () => dragger.lift(game, shelf, box, { among: selected, onBrief, onRest });
            if (box) dragger.whenStill(pickUp, onBrief);
            else pickUp();
          },
          [
            ...beside('Move earlier', among[at - 1], 'before'),
            ...beside('Move later', among[at + 1], 'after'),
          ],
          () => dragger.wasDrag,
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
  part: 'head' | 'row' | 'mini';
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
  const isWaiting = useSyncExternalStore(dragger.subscribe, () => dragger.get().waits === shelf);
  const view = useCallback(
    (next: ViewInstance | null) => dragger.addArea(shelf, part, next),
    [dragger, shelf, part],
  );
  return (
    <View ref={view} collapsable={false}>
      {children}
      {((isOver && !isPlain) || (isWaiting && part !== 'mini')) && (
        <View
          testID={isWaiting ? 'waiting-shelf' : 'drop-shelf'}
          pointerEvents="none"
          style={[
            styles.over,
            part === 'head' ? styles.overHead : part === 'row' && styles.overRow,
            isWaiting && styles.waiting,
          ]}
        />
      )}
    </View>
  );
}

/** The name of a bookcase, which a game can be dropped on. `light` is over it while it is under the finger. */
export function useNameDrop(id: string) {
  const dragger = use(DraggerContext);
  const place = useCallback((next: ViewInstance | null) => dragger?.addName(id, next), [dragger, id]);
  const state = useSyncExternalStore(
    dragger?.subscribe ?? (() => () => undefined),
    () => {
      const named = dragger?.get().named;
      return named?.id !== id ? null : named.takes ? 'takes' : 'waits';
    },
  );
  return { place, state };
}

/** Lets the row of names slide while a game is held at one of its ends. */
export function useNamesSlide(view: () => ViewInstance | null, slide: (distance: number) => boolean) {
  const dragger = use(DraggerContext);
  useEffect(() => {
    dragger?.addNamesRow({ view, slide });
    return () => dragger?.addNamesRow(null);
  });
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
  if (box?.box) return <BoxesInHand key={box.game.id} dragger={dragger} held={box} page={page} />;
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

const noFinger = new Animated.ValueXY();

/** Boxes on their way back to another shelf, after Undo. */
function Travelers({ dragger, page }: { dragger: GameDragger; page: ViewInstance | null }) {
  const trips = useSyncExternalStore(dragger.subscribe, () => dragger.get().trips);
  if (trips.length === 0) return null;
  const corner = rectOf(page) ?? { x: 0, y: 0 };
  const onPage = ({ x, y }: Point) => ({ x: x - corner.x, y: y - corner.y });
  return trips.map(({ id, shelf, box, at, to }, index) => (
    <HeldBox
      key={id}
      testID="going-back"
      looks={box.looks}
      size={box.size}
      pose={box.pose}
      turnsTo={dragger.poseOn(shelf, id) ?? box.pose}
      start={onPage(middleOf(at))}
      lead={onPage(middleOf(at))}
      trail={index}
      weight={0}
      pops={false}
      offset={noFinger}
      home={onPage(to)}
      falls={null}
      isSmall={false}
      isLeaving={false}
      onHome={() => dragger.comeHome(id)}
    />
  ));
}

/** The box in the hand, with the other selected ones behind it. */
function BoxesInHand({ dragger, held, page }: { dragger: GameDragger; held: Held; page: ViewInstance | null }) {
  const flight = useSyncExternalStore(dragger.subscribe, () => dragger.get().flight);
  const falls = useSyncExternalStore(dragger.subscribe, () => dragger.get().falls);
  const isLanding = useSyncExternalStore(dragger.subscribe, () => dragger.get().isLanding);
  const isNearBin = useSyncExternalStore(dragger.bin.subscribe, () => dragger.bin.get().isNear);
  const isNear = useSyncExternalStore(dragger.subscribe, () => dragger.get().isNearMini) || isNearBin;
  // The page itself stays where it is while something on it is dragged.
  const [corner] = useState(() => rectOf(page) ?? { x: 0, y: 0, ...Dimensions.get('window') });
  const onPage = ({ x, y }: Point) => ({ x: x - corner.x, y: y - corner.y });
  if (!held.rect) return null;
  const middleOf = ({ x, y, width, height }: Rect) => onPage({ x: x + width / 2, y: y + height / 2 });
  const lead = middleOf(held.rect);
  const count = held.all.length;
  // The held one is drawn last, so it is on top. It also leaves the hand first.
  return [held, ...held.mates]
    .map(({ game, rect, box }, trail) => {
      if (!box) return null;
      const to = flight?.to[game.id];
      return (
        <HeldBox
          key={game.id}
          testID={trail === 0 ? 'held-game' : 'held-mate'}
          looks={isStill() ? { ...box.looks, isLit: true } : box.looks}
          size={box.size}
          pose={box.pose}
          start={rect ? middleOf(rect) : lead}
          lead={lead}
          trail={trail}
          weight={count - 1}
          pops={held.pops}
          offset={dragger.offset}
          home={to ? onPage(to) : null}
          falls={falls && onPage(falls)}
          isSmall={isNear}
          isLeaving={isLanding && !to && !falls}
          onHome={() => dragger.arrive(game.id)}>
          {trail === 0 && count > 1 && !isLanding && <Count of={count} size={box.size} pose={box.pose} />}
          {trail === 0 && !isLanding && <WhereTo dragger={dragger} size={box.size} pose={box.pose} from={lead.x} wide={corner.width} />}
          {count === 1 && !isLanding && <TurnMark size={box.size} pose={box.pose} />}
        </HeldBox>
      );
    })
    .reverse();
}

/** How many are in the hand, on the corner of the first. */
function Count({ of, size, pose }: { of: number; size: BoxSize; pose: Pose }) {
  const styles = useStyles(makeStyles);
  const { wide, tall } = roomOf(size, pose);
  return (
    <View style={[styles.count, { left: wide / 2 - 14, top: -tall / 2 - 18 }]}>
      <AppText variant="control" tone="onAccent" maxFontSizeMultiplier={1.2}>
        {of}
      </AppText>
    </View>
  );
}

/** What letting go would do, over the box. Another shelf fills a bar first, because it only takes a box after a moment. */
function WhereTo({ dragger, size, pose, from, wide }: { dragger: GameDragger; size: BoxSize; pose: Pose; from: number; wide: number }) {
  const styles = useStyles(makeStyles);
  const waits = useSyncExternalStore(dragger.subscribe, () => dragger.get().waits);
  const goesTo = useSyncExternalStore(dragger.subscribe, () => {
    const { held, over } = dragger.get();
    return over && held && over.shelf !== held.from ? over.shelf : null;
  });
  const named = useSyncExternalStore(dragger.subscribe, () => dragger.get().named);
  if (named)
    return (
      // Under the box, because the names are at the top.
      <View style={[styles.above, { top: roomOf(size, pose).tall / 2 + 12 }]}>
        <Flag offset={dragger.offset} from={from} wide={wide}>
          <AppText variant="small" tone="onSelected" maxFontSizeMultiplier={1.2} numberOfLines={1}>
            {named.isIn ? `Already in ${named.label}` : named.takes ? `Add to ${named.label}` : `Hold for ${named.label}`}
          </AppText>
          {!named.takes && !named.isIn && <Fills key={named.id} />}
        </Flag>
      </View>
    );
  const shelf = waits ?? goesTo;
  if (!shelf || shelf === 'all') return null;
  const name = shelf === 'stand' ? 'Play' : shelf === 'upNext' ? 'Up next' : playStates[shelf];
  return (
    <View style={[styles.above, { bottom: roomOf(size, pose).tall / 2 + 20 }]}>
      <Flag offset={dragger.offset} from={from} wide={wide}>
        <AppText variant="small" tone="onSelected" maxFontSizeMultiplier={1.2} numberOfLines={1}>
          {waits ? (shelf === 'stand' ? 'Hold to play' : `Hold for ${name}`) : name}
        </AppText>
        {waits && <Fills key={waits} />}
      </Flag>
    </View>
  );
}
/** The sign at a box that is carried. At the side of the screen it stays whole and lets the box go on. `from` is where the middle of the box was, on a page so `wide`. */
function Flag({ offset, from, wide, children }: PropsWithChildren<{ offset: Animated.ValueXY; from: number; wide: number }>) {
  const styles = useStyles(makeStyles);
  const [half, setHalf] = useState(0);
  const need = Math.min(half + 6, wide / 2 - 1);
  const aside = offset.x.interpolate({
    inputRange: [-from, need - from, wide - need - from, wide - from],
    outputRange: [need, 0, 0, -need],
    extrapolate: 'clamp',
  });
  return (
    <Animated.View
      onLayout={({ nativeEvent }) => setHalf(nativeEvent.layout.width / 2)}
      style={[styles.flag, half > 0 && { transform: [{ translateX: aside }] }]}>
      {children}
    </Animated.View>
  );
}
function Fills() {
  const styles = useStyles(makeStyles);
  const [full] = useState(() => new Animated.Value(0.02));
  useEffect(() => {
    const fills = Animated.timing(full, { toValue: 1, duration: takesMs, easing: Easing.linear, useNativeDriver: true });
    fills.start();
    return () => fills.stop();
  }, [full]);
  return <Animated.View style={[styles.fills, { transformOrigin: 'left', transform: [{ scaleX: full }] }]} />;
}

const turnSize = 34;
/** The round arrow stays under the finger this long, so that one tap can follow another. */
const turnsAgainMs = 800;
/** Where the round arrow is, from the middle of a box. */
const turnSpot = (size: BoxSize, pose: Pose) => {
  const { wide, tall } = roomOf(size, pose);
  return { left: wide / 2 - turnSize * 0.6, top: -tall / 2 - turnSize * 0.4 };
};

/** The round arrow at the corner of a box. In the hand it says that another finger can turn it. */
function TurnMark({ size, pose }: { size: BoxSize; pose: Pose }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={[styles.turn, turnSpot(size, pose)]}>
      <TabGlyph name="turn" color={colors.onSurfaceRaised} />
    </View>
  );
}

/** The same on a chosen game, where a tap turns it. It fills the box's place with a view that has a size, or iOS never shows it. */
export function TurnButton({ title, size, pose, onTurn }: { title: string; size: BoxSize; pose: Pose; onTurn: () => void }) {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const [shown, setShown] = useState(pose);
  useEffect(() => {
    if (shown === pose) return;
    const timer = setTimeout(() => setShown(pose), turnsAgainMs);
    return () => clearTimeout(timer);
  }, [pose, shown]);
  const spot = turnSpot(size, shown);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Turn ${title}`}
      accessibilityHint="Cover, spine or lying down"
      onPress={onTurn}
      hitSlop={9}
      style={[styles.turn, { left: '50%', top: '50%', marginLeft: spot.left, marginTop: spot.top }]}>
      <TabGlyph name="turn" color={colors.onSurfaceRaised} />
    </Pressable>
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
    above: { position: 'absolute', left: -140, width: 280, alignItems: 'center' },
    flag: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      backgroundColor: colors.selected,
    },
    fills: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: colors.accent },
    turn: {
      position: 'absolute',
      width: turnSize,
      height: turnSize,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: turnSize / 2,
      borderWidth: heavyBorder,
      borderColor: colors.line,
      backgroundColor: colors.surfaceRaised,
    },
    count: {
      position: 'absolute',
      minWidth: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
      borderWidth: heavyBorder,
      borderColor: colors.line,
      backgroundColor: colors.accent,
    },
    // Still there for a quick second tap: iOS passes over what can't be seen at all.
    gone: { opacity: 0.02 },
    over: { ...StyleSheet.absoluteFill, borderColor: colors.onBackground, borderWidth: heavyBorder },
    waiting: { opacity: 0.45 },
    // Together they are one frame around the shelf.
    overHead: { left: 4, right: 4, borderBottomWidth: 0 },
    overRow: { left: 4, right: 4, borderTopWidth: 0 },
    cover: { boxShadow: '0 10px 18px rgba(0, 0, 0, 0.5)' },
  });
