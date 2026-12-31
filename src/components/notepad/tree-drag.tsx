/** Dragging lines in the folders. */

import { useTouchOrMouse } from '@/components/touch/touch-or-mouse';
import {
  createContext,
  use,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type PropsWithChildren,
  type ReactNode,
} from 'react';
import {
  Animated,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';

import { dropSpot, makeRoom, type Frame, type Shift } from '@/domain/basics/boxes';
import { landingAt, type Around, type Landing, type TreeLine } from '@/domain/writing/notepad';
import { buzz } from '@/state/haptics';
import { play } from '@/state/sounds';

import { SlideAside, stayTime } from '@/components/touch/motion';
import { Ghost, GhostLine, useLeaving } from '@/components/touch/drag-picture';
import { rectOf, type Rect } from '@/components/ui/rect';
import { Bin, TrashBin, type Binning } from '@/components/touch/trash-bin';

type Point = { x: number; y: number };
type Held = { line: TreeLine; label: string; rect: Rect | null };

/** What one game does with its lines, and the notes without a game with theirs. */
export type TreeSource = {
  around: Around | null;
  /** Saves it. False when everything stays as it is. */
  onDrop: (line: TreeLine, landing: Landing) => boolean;
  /** Held, and never moved. */
  onStay: (line: TreeLine) => void;
  toBin: (line: TreeLine) => Binning | null;
};

type Host = {
  /** Unfolds a folder that something is held over. */
  unfold: (key: string) => void;
  scrollBy: (distance: number) => void;
};

type Line = { line: TreeLine; label: string; isShut: boolean; view: ViewInstance };

type State = {
  held: Held | null;
  /** The finger has moved since, so it is being dragged. */
  isMoving: boolean;
  landing: Landing | null;
  /** How far the lines move to open a gap, by key. */
  room: Record<string, Shift>;
  /** Dropped, and waiting for the folders to be drawn with it in its new place. */
  isLanding: boolean;
};

const nothing: State = { held: null, isMoving: false, landing: null, room: {}, isLanding: false };
const tickMs = 33;
/** A finger that holds still moves this much anyway. */
const steady = 8;
const scrollStep = 12;
/** Close to the top or bottom the folders scroll. */
const near = 56;
/** A shut folder opens once something is held over it this long. */
const opensMs = 650;
/** Saving never takes this long, unless it fails. */
const longestSave = 500;

const where = ({ nativeEvent }: GestureResponderEvent): Point => {
  const { pageX, pageY } = nativeEvent.touches[0] ?? nativeEvent;
  return { x: pageX, y: pageY };
};

/**
 * Dragging a page to another place or folder. As with the games on Home, the line itself stays in its
 * folder, because taking it out would lose the touch, and a picture of it follows the finger.
 */
export class TreeDragger {
  state = nothing;
  readonly offset = new Animated.ValueXY();
  readonly bin = new Bin();
  private host: Host | null = null;
  private listeners = new Set<() => void>();
  private lines = new Map<string, Line>();
  private sources = new Map<string | null, TreeSource>();
  private area: ViewInstance | null = null;
  private finger: Point = { x: 0, y: 0 };
  private start: Point = { x: 0, y: 0 };
  private hover: { key: string; since: number } | null = null;
  private stay: ReturnType<typeof setTimeout> | undefined;
  private landed: ReturnType<typeof setTimeout> | undefined;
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
  setArea = (view: ViewInstance | null) => {
    this.area = view;
  };
  addSource(gameId: string | null, source: TreeSource | null) {
    if (source) this.sources.set(gameId, source);
    else this.sources.delete(gameId);
  }
  addLine(line: Line) {
    this.lines.set(line.line.key, line);
  }
  dropLine(key: string) {
    this.lines.delete(key);
  }
  /** What it would go in. The picture of what is dragged says so, because it covers that line. */
  intoLabel = () => {
    const { landing, isLanding } = this.state;
    return (!isLanding && landing?.into && this.lines.get(landing.into)?.label) || null;
  };

  lift(line: TreeLine, label: string) {
    buzz('hold');
    play('lift');
    this.stop();
    this.start = this.finger;
    this.offset.setValue({ x: 0, y: 0 });
    this.set({ ...nothing, held: { line, label, rect: rectOf(this.lines.get(line.key)?.view) } });
    this.stay = setTimeout(() => this.keepHolding(), stayTime());
  }
  private keepHolding() {
    const { held } = this.state;
    this.stop();
    if (held) this.sources.get(held.line.gameId)?.onStay(held.line);
  }
  touch = (event: GestureResponderEvent) => {
    this.finger = where(event);
  };
  /** The finger moved. A few points don't count yet. */
  move = (event: GestureResponderEvent) => {
    this.finger = where(event);
    const { held } = this.state;
    if (!held || this.state.isLanding) return;
    const by = { x: this.finger.x - this.start.x, y: this.finger.y - this.start.y };
    const isFirst = !this.state.isMoving;
    if (isFirst) {
      if (Math.max(Math.abs(by.x), Math.abs(by.y)) < steady) return;
      clearTimeout(this.stay);
      this.set({ ...this.state, isMoving: true });
      this.ticking = setInterval(() => this.tick(), tickMs);
    }
    this.offset.setValue(by);
    this.bin.follow(this.finger, this.sources.get(held.line.gameId)?.toBin(held.line) ?? null);
    // Every line is measured for this, so between two ticks once is enough.
    if (isFirst) this.look();
  };
  release = () => {
    const { held, isMoving } = this.state;
    if (!held || this.state.isLanding) return;
    if (!isMoving) return this.keepHolding();
    this.look();
    const { landing } = this.state;
    if (this.bin.drop()) return this.land();
    const saves = landing !== null && this.sources.get(held.line.gameId)?.onDrop(held.line, landing);
    if (!saves) return this.stop();
    buzz('tick');
    play('drop');
    this.land();
  };
  private land() {
    clearInterval(this.ticking);
    this.set({ ...this.state, isLanding: true });
    this.landed = setTimeout(this.stop, longestSave);
  }
  stop = () => {
    this.bin.close();
    this.hover = null;
    clearTimeout(this.stay);
    clearInterval(this.ticking);
    clearTimeout(this.landed);
    if (this.state.held) this.set(nothing);
  };
  /** The folders have changed. */
  settle() {
    if (this.state.isLanding) this.stop();
  }

  /**
   * Runs many times a second while a line is dragged, to scroll the folders and open the one under
   * the finger.
   */
  private tick() {
    const area = rectOf(this.area);
    if (area && !this.bin.get().isOver && this.isOnList(area)) {
      const { y } = this.finger;
      // Something held there already has to be moved a little further first.
      if (y < Math.min(area.y + near, this.start.y - steady)) this.host?.scrollBy(-scrollStep);
      else if (y > Math.max(area.y + area.height - near, this.start.y + steady))
        this.host?.scrollBy(scrollStep);
    }
    this.look();
    if (this.hover && Date.now() - this.hover.since > opensMs) {
      this.host?.unfold(this.hover.key);
      this.hover = null;
    }
  }
  private isOnList = ({ x, width }: Rect) => this.finger.x >= x && this.finger.x <= x + width;

  /** What letting go would do now. */
  private look() {
    const { held } = this.state;
    if (!held) return;
    const area = rectOf(this.area);
    const frames: Frame[] = [];
    // Beside the folders, or over the bin, it lands nowhere.
    if (!this.bin.get().isOver && (!area || this.isOnList(area))) {
      for (const [id, { view }] of this.lines) {
        const rect = rectOf(view);
        if (rect) frames.push({ id, ...rect });
      }
    }
    const { key } = held.line;
    const spot = dropSpot(
      frames.filter(({ id }) => id !== key),
      this.finger,
    );
    const over = spot && this.lines.get(spot.id);
    const around = over ? (this.sources.get(over.line.gameId)?.around ?? null) : null;
    const landing = over ? landingAt(held.line, over.line, spot.side, around) : null;
    if (!landing || !over?.isShut) this.hover = null;
    else if (this.hover?.key !== over.line.key) this.hover = { key: over.line.key, since: Date.now() };
    if (JSON.stringify(landing) === JSON.stringify(this.state.landing)) return;
    // In a shut folder there is no place to show.
    const gap = over?.isShut ? null : landing?.gap;
    this.set({ ...this.state, landing, room: gap ? makeRoom(frames, key, gap).others : {} });
  }
}

const DraggerContext = createContext<TreeDragger | null>(null);

export function useTreeDragger(): TreeDragger {
  const dragger = use(DraggerContext);
  if (!dragger) throw new Error('The folders need a TreeDragArea around them');
  return dragger;
}

/** The whole page, so what is dragged and the trash bin can be anywhere on it. */
export function TreeDragArea({
  dragger,
  style,
  children,
}: PropsWithChildren<{ dragger: TreeDragger; style: ViewStyle }>) {
  useEffect(() => dragger.stop, [dragger]);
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

/** The part of the folders one game answers for. `order` changes when a page has another place. */
export function useTreeSource(gameId: string | null, source: TreeSource, order: string) {
  const dragger = useTreeDragger();
  useEffect(() => dragger.addSource(gameId, source));
  useEffect(() => () => dragger.addSource(gameId, null), [dragger, gameId]);
  // Before it is drawn, or the others would jump back first.
  useLayoutEffect(() => dragger.settle(), [dragger, order]);
}

type LineProps = {
  line: TreeLine;
  label: string;
  isShut?: boolean;
  /** Left out for what stays where it is. */
  canMove?: boolean;
  /** `lift` picks it up, and `isInto` says that what is dragged would go in here. */
  children: (lift: () => void, isInto: boolean) => ReactNode;
};

/** The place of one line in the folders. */
export function TreeSpot({ line, label, isShut = false, canMove, children }: LineProps) {
  const dragger = useTreeDragger();
  const { key } = line;
  const { subscribe } = dragger;
  const isHeld = useSyncExternalStore(subscribe, () => dragger.get().held?.line.key === key);
  const isMoving = useSyncExternalStore(subscribe, () => dragger.get().isMoving);
  const by = useSyncExternalStore(subscribe, () => dragger.get().room[key]);
  const isInto = useSyncExternalStore(subscribe, () => dragger.get().landing?.into === key);
  // Where a gap is open for it, it can't be seen in its old place as well.
  const isGone = useSyncExternalStore(
    subscribe,
    () => isHeld && Boolean(dragger.get().landing?.gap || dragger.get().isLanding),
  );
  const [view, setView] = useState<ViewInstance | null>(null);
  // Each time, because what a line stands for can change while it stays.
  useEffect(() => {
    if (view) dragger.addLine({ line, label, isShut, view });
  });
  useEffect(() => () => dragger.dropLine(key), [dragger, key]);
  const touches = useTouchOrMouse({
    onTouchStart: dragger.touch,
    onTouchMove: dragger.move,
    onTouchEnd: dragger.release,
    onTouchCancel: dragger.stop,
  });
  return (
    <View
      ref={setView}
      collapsable={false}
      {...(canMove && touches)}
      style={isGone ? styles.gone : isHeld ? styles.held : undefined}>
      <SlideAside isOn={isMoving} by={by}>
        {children(() => dragger.lift(line, label), isInto)}
      </SlideAside>
    </View>
  );
}

/** What follows the finger. */
function Ghosts({ dragger, page }: { dragger: TreeDragger; page: ViewInstance | null }) {
  const held = useSyncExternalStore(dragger.subscribe, () => {
    const now = dragger.get();
    return now.isLanding ? null : now.held;
  });
  const shown = useLeaving(held);
  const into = useSyncExternalStore(dragger.subscribe, dragger.intoLabel);
  if (!shown?.rect) return null;
  const { line, label, rect } = shown;
  return (
    <Ghost
      key={line.key}
      testID="held-page"
      rect={rect}
      page={page}
      offset={dragger.offset}
      isLeaving={held === null}
      grows={1.03}>
      <GhostLine label={label} height={rect.height} note={into && `to ${into}`} />
    </Ghost>
  );
}

const styles = StyleSheet.create({
  held: { opacity: 0.3 },
  gone: { opacity: 0 },
});
