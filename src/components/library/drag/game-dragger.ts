/**
 * Dragging games on Home. This is the part that decides: it knows what is held, what is under the
 * finger, when the page has to scroll and where a game would land. It draws nothing.
 */

import { Animated, Dimensions, type GestureResponderEvent, type ViewInstance } from 'react-native';

import { Listeners } from '@/domain/basics/listeners';
import { fingerAt } from '@/components/touch/fingers';
import {
  edgePull,
  landingForce,
  roomOf,
  stepPose,
  type BoxSize,
  type Plan,
  type Seat,
} from '@/domain/shelves/bookcase';
import { cardSpot, makeCardRoom, type DropSpot, type Frame, type Shift } from '@/domain/basics/boxes';
import type { Game, PlayState } from '@/domain/games/game';
import type { Pose } from '@/domain/shelves/shelf';
import { buzz, isMotionReduced } from '@/state/haptics';
import { play } from '@/state/sounds';
import type { BoxLooks } from '@/components/bookcase/box';
import { stayTime } from '@/components/touch/motion';
import { rectOf, type Rect } from '@/components/ui/rect';
import { Bin, type Binning } from '@/components/touch/trash-bin';
import { OtherFinger } from './other-finger';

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

export type Point = { x: number; y: number };
/** How a game looks when it is lifted from a shelf of the bookcase. */
export type HeldLooks = {
  looks: BoxLooks;
  size: BoxSize;
  pose: Pose;
  /** Lies beside the stack before it. */
  apart?: boolean;
};
type Lifted = { game: Game; from: ShelfId; rect: Rect | null; box: HeldLooks | null };
export type Held = Lifted & {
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
  /** How the ones on both sides of that place stand, without the held one. */
  besides: (spot: DropSpot, held: string) => [Pose | null, Pose | null];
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
  /** Over the name of another bookcase, which takes the game too. It also stays where it is. */
  named: { id: string; label: string; isIn: boolean } | null;
  /** On one of the two spots that hang under the names of the bookcases: it is played, or its back is shown. */
  spot: DropPlace | null;
  /** Close to those, so it gets out of their way. */
  isNearSpots: boolean;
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
/** The little console and the little back of the box, which are there while one game is carried. */
export type DropPlace = 'play' | 'flip';
/** `at` is where it was in the window, and `to` the middle of where it stands now. */
type Trip = { id: string; shelf: ShelfId; box: HeldLooks; at: Rect; to: Point };

export type Host = {
  onDrop: (drop: GameDrop) => void;
  onDropMany?: (drop: ManyDrop) => void;
  /** Let go on the little back of its box. It keeps its place, and its back comes up close from `at`, in the window. */
  onFlip?: (game: Game, from: ShelfId, at: Point) => void;
  /** What the name of a bookcase can do with these games, and whether it has all of them already. Null for one that takes none. */
  nameFor?: (games: Game[], id: string) => { label: string; isIn: boolean } | null;
  /** Dropped on that name. They belong there too from then on. */
  onNamed?: (games: Game[], id: string) => void;
  /** A held game turns to stand like the two it is between. */
  matches?: boolean;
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

const nothing: State = {
  held: null,
  isMoving: false,
  over: null,
  named: null,
  spot: null,
  isNearSpots: false,
  room: {},
  isLanding: false,
  flight: null,
  falls: null,
  trips: [],
};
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
/** A finger that went this far to the side over the chosen game turns it. */
const swipedAt = 24;
/** A finger that hasn't moved for this long is at rest. */
const restsMs = 90;
/** So much of the box or of a spot has to be over the other, less to stay on it, and one has to win by a little. */
const covers = { takes: 0.25, keeps: 0.15, wins: 0.15 };
/** From here on the box makes itself small beside the spots. */
const nearSpots = 28;
/** A box doesn't turn more often than this to match the others. */
const matchMs = 260;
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

export const middleOf = ({ x, y, width, height }: Rect): Point => ({ x: x + width / 2, y: y + height / 2 });

type Finger = { identifier?: string | number; pageX: number; pageY: number };
/** The one that just came down, moved or left. A mouse has no number. */
const changed = ({ nativeEvent }: GestureResponderEvent): readonly Finger[] =>
  nativeEvent.changedTouches ?? [];
/** Where that finger is, also when others are on the screen. */
const whereIs = (event: GestureResponderEvent, id: Finger['identifier']): Point | null => {
  // In a browser this is a list without `find`.
  const finger = Array.from(event.nativeEvent.touches as readonly Finger[]).find(
    ({ identifier }) => identifier === id,
  );
  return finger ? { x: finger.pageX, y: finger.pageY } : null;
};

/**
 * Dragging a game to another place or shelf. The game itself stays in its shelf, because taking it
 * out would lose the touch. A picture of it follows the finger instead, over the whole page.
 */
export class GameDragger {
  state = nothing;
  readonly offset = new Animated.ValueXY();
  /** How fast the shelves go by under the box, in points a second. It hangs back a little with them. */
  readonly passing = new Animated.ValueXY();
  readonly bin = new Bin();
  private host: Host | null = null;
  private listeners = new Listeners();
  private cards = new Map<string, { shelf: ShelfId; id: string; view: ViewInstance }>();
  /** How the boxes on the shelves look, for the ones that come along with another. */
  private boxes = new Map<string, Omit<Lifted, 'rect'>>();
  /** The ones that are held up close, which aren't on their shelves then. */
  private near = new Set<string>();
  private page: ViewInstance | null = null;
  private landed = new Set<string>();
  /** Where every box was right before Undo. */
  private before: { places: Map<string, { id: string; at: Rect; box: HeldLooks }>; time: number } | null =
    null;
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
  /** The number of the finger that holds it, and of a second one. */
  private first: Finger['identifier'];
  private second: Finger['identifier'];
  private readonly other: OtherFinger = new OtherFinger({
    turn: (steps) => this.turnHeld(steps),
    scroll: (distance, ms) => this.alongWith(() => this.scrollPage(distance, ms)),
    slide: (at, distance, ms) =>
      this.alongWith(() => {
        const shelf = this.shelfAt(at.y);
        if (shelf) this.slideShelf(shelf, distance, ms);
      }),
  });
  private spots = new Map<DropPlace, ViewInstance>();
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
  private wasTurned = false;
  /** How it stood before it was made to match the ones beside it. */
  private unmatched: Pose | null = null;
  private matchedAt = 0;
  private isSwiped = false;
  private stay: ReturnType<typeof setTimeout> | undefined;
  private landing: ReturnType<typeof setTimeout> | undefined;
  private ticking: ReturnType<typeof setInterval> | undefined;

  subscribe = this.listeners.add;
  get = () => this.state;
  private set(next: State) {
    this.state = next;
    this.listeners.tell();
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
  private touchedAt: { shelf: ShelfId; id: string } | null = null;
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
  /** The little console and the little back, while they are there. */
  addSpot(place: DropPlace, view: ViewInstance | null) {
    if (view) this.spots.set(place, view);
    else this.spots.delete(place);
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
    {
      among,
      onBrief,
      onRest,
      pops = true,
    }: { among?: Game[]; onBrief?: () => void; onRest?: () => void; pops?: boolean } = {},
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
    this.passing.setValue({ x: 0, y: 0 });
    this.wasTurned = false;
    this.unmatched = null;
    this.endTrips();
    this.set({ ...nothing, held: { game, from, rect, box, all, mates: mates.slice(0, mostMates), pops } });
    if (box && rect) this.planners.get(from)?.onLift(rect.x + rect.width / 2);
    // A box in the hand stays there. Its menu is on its back.
    if (!box) this.stay = setTimeout(() => this.keepHolding(), stayTime());
  }
  /** With a tap of another finger, while it is carried: its cover, its spine, and lying down. */
  turnHeld = (steps = 1) => {
    const { held, isLanding } = this.state;
    if (!held?.box || held.all.length > 1 || isLanding) return;
    buzz('pick');
    play('turn');
    this.wasTurned = true;
    this.set({
      ...this.state,
      held: { ...held, box: { ...held.box, pose: stepPose(held.box.pose, steps), apart: false } },
    });
    this.look(true);
  };
  private keepHolding() {
    const { held } = this.state;
    this.stop();
    if (held) this.host?.onStay(held.game);
  }
  touch = (event: GestureResponderEvent, at: { shelf: ShelfId; id: string } | null = null) => {
    // Another finger, on the place that the held one left.
    if (this.state.held) return;
    this.touchedAt = at;
    this.first = changed(event)[0]?.identifier;
    this.finger = whereIs(event, this.first) ?? fingerAt(event);
    this.down = this.finger;
    this.touched = Date.now();
    this.wasDrag = false;
    this.isTouched = true;
    this.forget();
  };
  /**
   * A game that is drawn anew under the finger, such as one that a swipe laid on a stack, never hears that
   * the finger left. Its shelf would stay still for good.
   */
  leftPage(shelf: ShelfId, id: string) {
    const { touchedAt } = this;
    if (!this.isTouched || this.state.held || touchedAt?.shelf !== shelf || touchedAt.id !== id) return;
    this.isTouched = false;
    this.forget();
    this.still(shelf, false);
  }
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
  /** The same for one shelf only, so that the page can still be scrolled from there. */
  stillShelf(shelf: ShelfId, on: boolean) {
    this.isSwiped = false;
    this.planners.get(shelf)?.still(on);
  }
  /** Whether a finger just swiped over the chosen game: a step on to the right, a step back to the left. Once for each touch. */
  swiped = (event: GestureResponderEvent): 1 | -1 | 0 => {
    if (this.state.held || this.isSwiped) return 0;
    const at = whereIs(event, this.first) ?? fingerAt(event);
    const by = { x: at.x - this.down.x, y: at.y - this.down.y };
    if (Math.abs(by.x) < swipedAt || Math.abs(by.x) < Math.abs(by.y) * 1.2) return 0;
    this.isSwiped = true;
    this.wasDrag = true;
    this.forget();
    return by.x > 0 ? 1 : -1;
  };
  /** Whether a finger on a selected game has begun to drag it. */
  begins = (event: GestureResponderEvent) => {
    if (this.state.held) return false;
    this.finger = whereIs(event, this.first) ?? fingerAt(event);
    return Math.hypot(this.finger.x - this.down.x, this.finger.y - this.down.y) > dragsAt;
  };
  /** The finger moved. A few points don't count yet, and from then on the game is being dragged. */
  move = (event: GestureResponderEvent) => {
    const was = this.finger;
    const at = this.first === undefined ? fingerAt(event) : whereIs(event, this.first);
    if (!at) return;
    this.finger = at;
    const now = Date.now();
    const ms = Math.max(4, now - this.hurry.at);
    const speed = (Math.hypot(this.finger.x - was.x, this.finger.y - was.y) / ms) * 1000;
    this.hurry = { speed: ms > restsMs ? 0 : this.hurry.speed * 0.6 + speed * 0.4, at: now };
    if (!this.state.held || this.state.isLanding) return;
    const by = { x: this.finger.x - this.start.x, y: this.finger.y - this.start.y };
    if (!this.state.isMoving) {
      if (Math.max(Math.abs(by.x), Math.abs(by.y)) < steady) return;
      this.beginMoving();
    }
    this.offset.setValue(by);
    const { held } = this.state;
    this.bin.follow(this.finger, this.binning(held));
    this.look();
  };
  /**
   * From now on the game follows the finger. A clock runs along, because the page also has to scroll while
   * the finger is still at its edge.
   */
  private beginMoving() {
    if (this.state.isMoving) return;
    clearTimeout(this.stay);
    this.wasDrag = true;
    this.set({ ...this.state, isMoving: true });
    this.ticked = Date.now();
    this.ticking = setInterval(() => this.tick(), tickMs);
  }
  /** Whether the finger that holds the game is still down. Then another one left. */
  isStillDown = (event: GestureResponderEvent) =>
    this.first !== undefined && whereIs(event, this.first) !== null;
  /** Another finger came down, moved or left while a game is carried. */
  otherDown = (event: GestureResponderEvent) => {
    const { held, isLanding } = this.state;
    const [finger] = changed(event);
    if (!held?.box || isLanding || !finger || event.nativeEvent.touches.length < 2) return;
    if (finger.identifier === this.first) return;
    this.second = finger.identifier;
    this.other.start({ x: finger.pageX, y: finger.pageY }, this.finger);
  };
  otherMoved = (event: GestureResponderEvent) => {
    if (this.second === undefined) return;
    const at = whereIs(event, this.second);
    if (at) this.other.move(at, whereIs(event, this.first) ?? this.finger);
  };
  otherLeft = (event: GestureResponderEvent) => {
    if (this.second === undefined || whereIs(event, this.second)) return;
    this.second = undefined;
    this.other.end();
  };
  /** The shelves go by under a box that may not have moved itself yet. */
  private alongWith(scroll: () => void): void {
    if (!this.state.held || this.state.isLanding) return this.other.stop();
    this.beginMoving();
    scroll();
    this.look();
  }
  private scrollPage(distance: number, ms: number) {
    this.passing.setValue({ x: 0, y: (-distance / Math.max(1, ms)) * 1000 });
    this.host?.scrollBy(distance);
  }
  private slideShelf(shelf: ShelfId, distance: number, ms: number) {
    this.passing.setValue({ x: (-distance / Math.max(1, ms)) * 1000, y: 0 });
    this.shelves.get(shelf)?.(distance);
  }
  toBin = (game: Game, from: ShelfId) => this.host?.toBin(game, from) ?? null;
  /** What the trash bin offers for what is held. */
  private binning({ game, from, all }: Held) {
    const many = all.length > 1 && this.host?.manyToBin;
    return (
      (many
        ? many(
            all.map((one) => one.game),
            from,
          )
        : this.host?.toBin(game, from)) ?? null
    );
  }
  /** Also without a finger, from an action for VoiceOver. */
  drop(drop: GameDrop) {
    this.watchPlace(drop);
    this.host?.onDrop(drop);
  }
  private watchPlace({ from, to }: { from: ShelfId; to: ShelfId }) {
    // The stand keeps its height, and is built anew for another game, so there is nothing to measure.
    const y = from === to || to === 'stand' ? null : this.rowStart(to);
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
  /** The finger let go. Depending on what came before, that was a tap, a hold or a drop. */
  release = () => {
    const { waiting } = this;
    this.endOther();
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
    if (falls && held.box && !isMotionReduced()) {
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
  /** Decides where a dropped game goes and tells the page, which saves it. */
  private letGo(held: Held, over: State['over']) {
    const { all, game, from } = held;
    // There are four ways to end, checked in this order: on the button that turns a box over, on the name
    // of another bookcase, back where it came from, and on a shelf.
    const { named, spot } = this.state;
    if (spot === 'flip') {
      const at = held.rect && this.middle(held.rect);
      this.stop();
      if (at) this.host?.onFlip?.(game, from, at);
      return;
    }
    if (named) {
      this.fly(from, null, false);
      if (!named.isIn)
        this.host?.onNamed?.(
          all.map((one) => one.game),
          named.id,
        );
      return;
    }
    const wasApart = held.box?.apart ?? false;
    const apart = over?.plan?.apart ?? false;
    const moves =
      over &&
      (all.some((one) => one.from !== over.shelf) ||
        Object.keys(this.state.room).length > 0 ||
        (all.length === 1 && (apart !== wasApart || this.wasTurned)));
    if (!moves) {
      this.fly(from, null, false);
      return this.rested?.();
    }
    // On a shelf. One game keeps the way it was turned, and several are put there together.
    const drop = { to: over.shelf, spot: over.spot, apart };
    // A copy of the one on the stand is on its own shelf, so the shelves may stay as they are.
    const isThere =
      over.shelf !== from && all.length === 1 && this.host?.isThere?.(game, over.shelf) === true;
    this.fly(over.shelf, over.plan ?? null, !isThere);
    if (all.length === 1)
      return this.drop({
        ...drop,
        game,
        from,
        ...((this.wasTurned || this.unmatched) && { pose: held.box?.pose }),
      });
    this.watchPlace({
      from: from === over.shelf ? (all.find((one) => one.from !== from)?.from ?? from) : from,
      to: over.shelf,
    });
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
      const place = seat
        ? this.planners.get(shelf)?.spotOf(seat, one.box?.pose ?? 'cover', one.box?.size)
        : waits
          ? null
          : own;
      if (place) to[id] = place;
    }
    // On a shut shelf there is no place to land on, so it fades there.
    if (!held || !to[held.game.id] || (isMotionReduced() && !waits)) {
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
  private endOther() {
    this.second = undefined;
    this.other.stop();
  }
  /** The page goes away. */
  leave = () => {
    this.stop();
    this.endTrips();
  };
  stop = () => {
    this.isTouched = false;
    this.forget();
    this.endOther();
    this.bin.close();
    clearTimeout(this.stay);
    clearInterval(this.ticking);
    clearTimeout(this.landing);
    if (this.state.held) this.set(nothing);
  };
  /** Before Undo. Games that are on another shelf after it travel there. */
  remember = () => {
    this.before = null;
    if (isMotionReduced() || this.state.held) return;
    const places = new Map<string, { id: string; at: Rect; box: HeldLooks }>();
    for (const [key, { game, from, box }] of this.boxes) {
      const at = box && this.placeOf(from, game.id);
      if (box && at) places.set(key, { id: game.id, at, box });
    }
    this.before = { places, time: Date.now() };
  };
  /** After Undo: finds the boxes that are on another shelf now, and sends them there. */
  private travel() {
    const { before } = this;
    if (!before) return;
    if (Date.now() - before.time > takesBackMs) return void (this.before = null);
    const trips = [...before.places].flatMap(([key, { id, at, box }]) => {
      if (this.boxes.has(key)) return [];
      const now = [...this.boxes].find(
        ([other, one]) => one.game.id === id && !before.places.has(other),
      )?.[1];
      const to = now && this.placeOf(now.from, id);
      if (!now?.box || !to) return [];
      before.places.delete(key);
      return [
        { id, shelf: now.from, box: { ...now.box, apart: box.apart, pose: box.pose }, at, to: middleOf(to) },
      ];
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

  /** Runs many times a second while something is dragged, to scroll the page and the shelf under it. */
  private tick() {
    const now = Date.now();
    const ms = Math.min(50, now - this.ticked);
    this.ticked = now;
    if (this.slideNames()) return;
    // Nothing may scroll away from under a finger that has found its place.
    if (this.bin.get().isOver || this.state.named || this.state.spot) {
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
    if (down) this.scrollPage(down, ms);
    const across = this.paced('x', pull.x, ms);
    if (over && across) this.slideShelf(over.shelf, across, ms);
    this.look();
  }

  /** Where the games of a shelf are on the screen right now, for the list view. */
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
  private look(isLast = false) {
    const { held, over } = this.state;
    if (!held) return;
    if (this.bin.get().isOver) {
      if (over || this.state.named || this.state.spot)
        this.set({ ...this.state, over: null, named: null, spot: null, room: {} });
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

  /**
   * Which of the two spots the held box is on. It goes by the box, and not by the finger: Mitch had the box
   * over the console and the finger below it, and it has to go in there.
   */
  private spotUnder(held: Held, rect: Rect): { on: DropPlace | null; isNear: boolean } {
    const nothingThere = { on: null, isNear: false };
    if (!held.box || held.all.length > 1) return nothingThere;
    const at = this.middle(rect);
    const { wide, tall } = roomOf(held.box.size, held.box.pose);
    const box = { x: at.x - wide / 2, y: at.y - tall / 2, width: wide, height: tall };
    const { finger } = this;
    let best: { place: DropPlace; share: number } | null = null;
    let isNear = false;
    for (const [place, view] of this.spots) {
      const spot = rectOf(view);
      if (!spot) continue;
      const across = Math.min(box.x + wide, spot.x + spot.width) - Math.max(box.x, spot.x);
      const down = Math.min(box.y + tall, spot.y + spot.height) - Math.max(box.y, spot.y);
      if (across > -nearSpots && down > -nearSpots) isNear = true;
      const isUnderFinger =
        finger.x >= spot.x &&
        finger.x <= spot.x + spot.width &&
        finger.y >= spot.y &&
        finger.y <= spot.y + spot.height;
      const isOn = this.state.spot === place;
      const share = isUnderFinger
        ? 1
        : (Math.max(0, across) * Math.max(0, down)) /
          Math.max(1, Math.min(wide * tall, spot.width * spot.height));
      if (share < (isOn ? covers.keeps : covers.takes)) continue;
      const weighs = share + (isOn ? covers.wins : 0);
      if (!best || weighs > best.share) best = { place, share: weighs };
    }
    return { on: best?.place ?? null, isNear };
  }
  /** Names that don't fit slide by while a box is held at an end of their row. None of them counts until it rests. */
  private slideNames(): boolean {
    const { held, named, isLanding } = this.state;
    const row = held?.box && !isLanding ? rectOf(this.namesRow?.view()) : null;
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
    if (named) this.set({ ...this.state, named: null });
    return true;
  }
  /** The name of a bookcase under the finger. */
  private nameAt({ x, y }: Point): string | null {
    for (const [id, view] of this.names) {
      const rect = rectOf(view);
      if (rect && x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height)
        return id;
    }
    return null;
  }
  /** Goes by the middle of the box and not by the finger, because that is what one looks at. */
  private lookInBookcase(held: Held, rect: Rect, isLast: boolean) {
    const { all, box } = held;
    const at = this.middle(rect);
    const { over } = this.state;
    const ids = all.map(({ game }) => game.id);
    // Closes the gap a game leaves behind, on every shelf it didn't stay on.
    const closeUp = (shelf: ShelfId | null) => {
      const room: State['room'] = {};
      for (const from of new Set(all.map((one) => one.from)))
        if (shelf !== from)
          for (const [id, shift] of Object.entries(this.planners.get(from)?.leave(ids) ?? {}))
            room[`${from}/${id}`] = shift;
      return room;
    };
    // First the names of the bookcases, above the shelves.
    const name = this.nameAt(this.finger);
    if (name !== null && name === this.state.named?.id) return;
    const named =
      name !== null &&
      this.host?.nameFor?.(
        all.map(({ game }) => game),
        name,
      );
    if (name !== null && named) {
      buzz('pick');
      // It stays where it is as well, so its shelf keeps its place open.
      return this.set({
        ...this.state,
        over: null,
        spot: null,
        named: { ...named, id: name },
        room: {},
      });
    }
    if (this.state.named) this.set({ ...this.state, named: null });
    // Then the round spots beside the console, such as Play.
    const { on, isNear } = this.spotUnder(held, rect);
    if (on) {
      if (this.state.spot === on) return;
      buzz('tick');
      return this.set({
        ...this.state,
        isNearSpots: true,
        spot: on,
        over: on === 'play' ? { shelf: 'stand', spot: null } : null,
        room: on === 'play' ? closeUp('stand') : {},
      });
    }
    if (this.state.spot) this.set({ ...this.state, spot: null, over: null });
    if (isNear !== this.state.isNearSpots) this.set({ ...this.state, isNearSpots: isNear });
    // Then the shelves. The one it is on wins near the border, or it would flicker between the two.
    const isStillOn = over && [-sticky, sticky].some((by) => this.shelfAt(at.y + by) === over.shelf);
    const shelf = isStillOn ? over.shelf : this.shelfAt(at.y);
    if (!shelf || (shelf === 'stand' && all.length > 1)) return;
    if (over && over.shelf !== shelf && !all.some(({ from }) => from === shelf)) buzz('tick');
    const now = Date.now();
    // In a fast move gaps don't open at every game it passes. They would only make everything jump.
    if (!isLast && over?.shelf === shelf && Math.abs(this.speed.x) > fast && now - this.gapAt < gapMs) return;
    const poses = all.map(({ game, from }, at) =>
      at === 0 && all.length === 1 && box
        ? box.pose
        : (this.planners.get(from)?.poseOf(game.id) ?? box?.pose ?? 'cover'),
    );
    const planAt = (x: number) =>
      this.planners.get(shelf)?.plan(
        all.map(({ game }) => game),
        poses,
        { ...at, x },
      );
    // Nothing is drawn again while the gap would stay where it is.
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
    this.set({ ...this.state, over: { shelf, spot: plan?.spot ?? null, plan }, room });
    this.match(shelf, plan?.spot ?? null);
  }
  /** Between two that stand the same way it stands like them, unless a finger turned it. */
  private match(shelf: ShelfId, spot: DropSpot | null) {
    const { held } = this.state;
    if (!this.host?.matches || !held?.box || held.all.length > 1 || this.wasTurned) return;
    const now = Date.now();
    if (now - this.matchedAt < matchMs) return;
    const [before, after] =
      (spot && this.planners.get(shelf)?.besides(spot, held.game.id)) ?? ([null, null] as const);
    const own = this.unmatched ?? held.box.pose;
    const pose = before && before === after ? before : own;
    if (pose === held.box.pose) return;
    this.matchedAt = now;
    this.unmatched = own;
    this.set({ ...this.state, held: { ...held, box: { ...held.box, pose } } });
  }
}
