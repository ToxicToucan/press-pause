/**
 * Reordering things by holding and dragging them: boxes on a page and tabs. Nothing trades places
 * until the finger lets go. Until then the others only slide aside.
 */

import { useTouchOrMouse } from '@/components/touch/touch-or-mouse';
import { useFocusEffect } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
  type RefObject,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type ScrollViewInstance,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
import Moving from 'react-native-reanimated';

import { dropSpot, makeRoom, type DropSpot, type Frame, type Shift } from '@/domain/basics/boxes';
import { buzz, isMotionReduced } from '@/state/haptics';
import { useBackKey } from '@/components/tabs/back-key';
import { play } from '@/state/sounds';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

import { AppText } from '@/components/ui/app-text';
import type { Slide } from '@/components/page/box-context';
import { Button } from '@/components/ui/button';
import { SlideAside, stayTime, useAnimatedNumber, useFillRoom } from './motion';
import { useBin, type Bin, type Binning } from './trash-bin';

const tickMs = 33;
/** Close to the top or bottom of the screen the page starts to scroll. */
const edge = 90;
/** The same for a row or strip of tabs. */
const smallEdge = 36;
const scrollStep = 14;
/** The windows have shut by then. */
const snapped = 220;
/** They have opened again, as good as. */
const reopened = 360;
/** The held box drops into the gap. */
const landMs = 120;
/** Saving the new order never takes this long, unless it fails. */
const longestSave = 500;
/** A finger that holds still moves this much anyway. */
const steady = 8;
/** A box held by its middle comes up to the finger when it shuts, with this much of it below. */
const lowestGrip = 14;

type Point = { x: number; y: number };
type Drag = {
  id: string;
  finger: Point;
  /** From the corner of the box to the finger. Known once the box is measured. */
  grip: Point | null;
  /** Set until the finger moves: what happens when it stays where it is, and where that was. */
  waiting?: { from: Point; onStay: () => void };
};

/** The browser preview has the place only in the list of fingers. */
const where = ({ nativeEvent }: GestureResponderEvent): Point => {
  const { pageX, pageY } = nativeEvent.touches[0] ?? nativeEvent;
  return { x: pageX, y: pageY };
};

/** What the page needs to end the moving when something else is tapped. */
export type TapAway = { holds: (target: unknown) => boolean; end: () => void };

export type Arranger = {
  /** Null while nothing can be moved. */
  away: TapAway | null;
  /** The boxes are shut, wobble, and can be moved. */
  isOn: boolean;
  /** One box is dragged and that's all, so it ends when the finger lets go. */
  isOnce: boolean;
  /** The page has to keep still: something on it is under the finger. */
  isLocked: boolean;
  /** The box that is pulled to the side, if any. */
  slid: { id: string; slide: Slide } | null;
  setSlide: (id: string, slide: Slide) => void;
  /** The box under the finger. */
  heldId: string | null;
  /** How far the others move to open a gap where it would land. */
  room: Record<string, Shift>;
  offset: Animated.ValueXY;
  /** It went in the trash bin, and is about to leave the page. */
  isBinned: boolean;
  /** The page draws it with `TrashBin`. */
  bin: Bin;
  /** `grab` lifts the box that is being held as well. */
  start: (id: string, grab: boolean) => void;
  /** Picks up what is held, as on the Home Screen: moving the finger drags it, holding still is `onStay`. */
  lift: (id: string, onStay: () => void) => void;
  stop: () => void;
  register: (id: string, view: ViewInstance | null) => void;
  viewOf: (id: string) => ViewInstance | undefined;
  touch: (event: GestureResponderEvent) => void;
  move: (event: GestureResponderEvent) => void;
  release: () => void;
  cancel: () => void;
};

type Options = {
  scroller: RefObject<ScrollViewInstance | null>;
  /** How far the page is scrolled. */
  place: () => number;
  /** Saves the new place. False when it is the old one. */
  onDrop: (id: string, spot: DropSpot) => boolean;
  /** Everything in order, as saved. What was dropped stays in the gap until this changes. */
  order: string;
  /** A row that is dragged and scrolled sideways. */
  across?: boolean;
  /** What scrolls, when that isn't the whole screen. */
  areaRef?: RefObject<ViewInstance | null>;
  /** Boxes shut while they are moved. Tabs and the lines of a list stay as they are. */
  what?: 'boxes' | 'tabs' | 'lines';
  /** What the trash bin does with one, or null for what can't be taken away. */
  toBin?: (id: string) => Binning | null;
  /** The bin of the page, when the page has one already. */
  bin?: Bin;
};

/**
 * Moving the boxes of a page by dragging. The others only look like they move out of the way.
 * Nothing trades places until the finger lets go, so the held box is never taken off the page,
 * which would lose the touch.
 */
export function useArranging({
  scroller,
  place,
  onDrop,
  order,
  across = false,
  areaRef,
  what = 'boxes',
  toBin,
  bin: given,
}: Options): Arranger {
  const { height } = useWindowDimensions();
  const own = useBin();
  const bin = given ?? own;
  const [isBinned, setIsBinned] = useState(false);
  const limits = useRef<[number, number] | null>(null);
  const [mode, setMode] = useState<'once' | 'many' | null>(null);
  const isOn = mode !== null;
  const [heldId, setHeldId] = useState<string | null>(null);
  const [spot, setSpot] = useState<DropSpot | null>(null);
  const [room, setRoom] = useState(noRoom);
  /** The order something was dropped in, until the new one is on the page. */
  const [landing, setLanding] = useState<string | null>(null);
  if (landing !== null && landing !== order) {
    // At once with the new order, or the others would jump back first.
    setLanding(null);
    setHeldId(null);
    setSpot(null);
    setRoom(noRoom);
    setIsBinned(false);
    if (mode === 'once') setMode(null);
  }
  const [slid, setSlid] = useState<Arranger['slid']>(null);
  const [offset] = useState(() => new Animated.ValueXY());
  const isDragged = heldId !== null && landing === null;
  useEffect(() => {
    if (!isDragged || room === noRoom) return;
    buzz('pick');
    play('slide');
  }, [room, isDragged]);
  const views = useRef(new Map<string, ViewInstance>());
  const frames = useRef(new Map<string, Frame>());
  const finger = useRef<Point>({ x: 0, y: 0 });
  const drag = useRef<Drag | null>(null);
  const stay = useRef<ReturnType<typeof setTimeout>>(undefined);
  const landed = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(stay.current);
      clearTimeout(landed.current);
    },
    [],
  );

  const measure = useCallback(() => {
    areaRef?.current?.measureInWindow((x, y, width, tall) => {
      limits.current = across ? [x, x + width] : [y, y + tall];
    });
    for (const [id, view] of views.current) {
      view.measureInWindow((x, y, width, tall) => frames.current.set(id, { id, x, y, width, height: tall }));
    }
  }, [areaRef, across]);

  const follow = useCallback(() => {
    const now = drag.current;
    const frame = now && frames.current.get(now.id);
    if (!now || !frame || now.waiting) return;
    now.grip ??= { x: now.finger.x - frame.x, y: now.finger.y - frame.y };
    if (what === 'boxes') now.grip.y = Math.min(now.grip.y, Math.max(lowestGrip, frame.height - lowestGrip));
    offset.setValue({ x: now.finger.x - now.grip.x - frame.x, y: now.finger.y - now.grip.y - frame.y });
    // Over the bin it lands nowhere on the page.
    if (bin.get().isOver) {
      setSpot(null);
      setRoom(noRoom);
      return;
    }
    const others = [...frames.current.values()].filter(({ id }) => id !== now.id && views.current.has(id));
    const next = dropSpot(others, now.finger, across);
    setSpot((old) => (old?.id === next?.id && old?.side === next?.side ? old : next));
    const { others: shifts } = next ? makeRoom([...others, frame], now.id, next, across) : { others: noRoom };
    // Measured again and again while boxes shut, and only drawn when something changed.
    setRoom((old) => (isSame(old, shifts) ? old : shifts));
  }, [offset, across, what, bin]);

  useEffect(() => {
    if (!heldId) return;
    const timer = setInterval(() => {
      const at = drag.current?.finger[across ? 'x' : 'y'];
      if (at === undefined || drag.current?.waiting) return;
      const [first, last] = (areaRef && limits.current) ?? [0, height];
      const near = areaRef ? smallEdge : edge;
      const by = bin.get().isOver ? 0 : at < first + near ? -scrollStep : at > last - near ? scrollStep : 0;
      if (by)
        scroller.current?.scrollTo({ [across ? 'x' : 'y']: Math.max(0, place() + by), animated: false });
      measure();
      follow();
    }, tickMs);
    return () => clearInterval(timer);
  }, [heldId, height, scroller, place, measure, follow, across, areaRef, bin]);

  /** Shutting every box moves the page. This one stays where it was on the screen, or at the finger. */
  const keep = (id: string) => {
    const top = frames.current.get(id)?.y;
    if (top === undefined) return;
    const before = drag.current ? Math.max(top, drag.current.finger.y - 2 * lowestGrip) : top;
    setTimeout(() => {
      views.current.get(id)?.measureInWindow((_, y) => {
        scroller.current?.scrollTo({ y: Math.max(0, place() + y - before), animated: false });
      });
    }, snapped);
  };

  /** The boxes open again above and below the one that was dropped, so it may need to be scrolled back. */
  const show = (id: string) => {
    setTimeout(() => {
      views.current.get(id)?.measureInWindow((_, y) => {
        if (y > edge && y < height - 2 * edge) return;
        scroller.current?.scrollTo({ y: Math.max(0, place() + y - 2 * edge), animated: !isMotionReduced() });
      });
    }, reopened);
  };

  const letGo = useCallback(() => {
    clearTimeout(stay.current);
    clearTimeout(landed.current);
    drag.current = null;
    bin.close();
    offset.setValue({ x: 0, y: 0 });
    setIsBinned(false);
    setLanding(null);
    setHeldId(null);
    setSpot(null);
    setRoom(noRoom);
  }, [offset, bin]);
  // Shut, the page was short, so it is near the top already and stays there.
  const end = useCallback(() => {
    letGo();
    setMode(null);
  }, [letGo]);
  const holds = useCallback(
    (target: unknown) => [...views.current.values()].some((view) => view.contains(target as ViewInstance)),
    [],
  );
  const away = useMemo(() => (isOn ? { holds, end } : null), [isOn, holds, end]);
  // Another page is somewhere else too.
  useFocusEffect(useCallback(() => end, [end]));

  const setSlide = useCallback(
    (id: string, slide: Slide) => setSlid((old) => (slide ? { id, slide } : old?.id === id ? null : old)),
    [],
  );

  /** Into the gap, to wait there for the new order. */
  const land = (id: string, into: DropSpot) => {
    const { held } = makeRoom([...frames.current.values()], id, into, across);
    if (isMotionReduced()) offset.setValue(held);
    // Not on the native side, because each step is passed on to the view's own value in `SlideAside`.
    else Animated.timing(offset, { toValue: held, duration: landMs, useNativeDriver: false }).start();
    drag.current = null;
    buzz('tick');
    play('drop');
    setLanding(order);
    landed.current = setTimeout(mode === 'once' ? end : letGo, longestSave);
  };

  const grab = (id: string) => {
    buzz('tick');
    play('lift');
    letGo();
    drag.current = { id, finger: finger.current, grip: null };
    follow();
    setHeldId(id);
  };
  const start: Arranger['start'] = (id, grabs) => {
    clearTimeout(landed.current);
    setSlid(null);
    frames.current.clear();
    measure();
    if (!isOn) {
      setMode('many');
      if (what === 'boxes') keep(id);
      AccessibilityInfo.announceForAccessibility(
        what === 'boxes'
          ? 'Moving the boxes. Done is at the top.'
          : 'Arranging the tabs. Done is beside them.',
      );
    }
    if (grabs) grab(id);
  };

  return {
    away,
    isOn,
    isOnce: mode === 'once',
    isLocked: heldId !== null || slid?.slide === 'moving',
    slid,
    setSlide,
    heldId,
    room,
    offset,
    isBinned,
    bin,
    start,
    stop: () => {
      if (isOn) end();
    },
    register: (id, view) => {
      if (view) views.current.set(id, view);
      else {
        views.current.delete(id);
        frames.current.delete(id);
      }
    },
    viewOf: (id) => views.current.get(id),
    lift: (id, onStay) => {
      if (isOn) return start(id, true);
      play('lift');
      letGo();
      setSlid(null);
      frames.current.clear();
      measure();
      drag.current = { id, finger: finger.current, grip: null, waiting: { from: finger.current, onStay } };
      setHeldId(id);
      clearTimeout(stay.current);
      stay.current = setTimeout(() => {
        letGo();
        onStay();
      }, stayTime());
    },
    touch: (event) => {
      finger.current = where(event);
    },
    move: (event) => {
      finger.current = where(event);
      const now = drag.current;
      if (!now) return;
      now.finger = finger.current;
      if (now.waiting) {
        const { from } = now.waiting;
        if (Math.max(Math.abs(now.finger.x - from.x), Math.abs(now.finger.y - from.y)) < steady) return;
        clearTimeout(stay.current);
        now.waiting = undefined;
        setMode('once');
        if (what === 'boxes') keep(now.id);
      }
      bin.follow(now.finger, toBin?.(now.id) ?? null);
      follow();
    },
    release: () => {
      const now = drag.current;
      if (!now) return;
      clearTimeout(stay.current);
      if (now.waiting) {
        // Let go without moving it: the same as holding on.
        letGo();
        return now.waiting.onStay();
      }
      if (bin.drop()) {
        drag.current = null;
        setIsBinned(true);
        setLanding(order);
        landed.current = setTimeout(mode === 'once' ? end : letGo, longestSave);
        return;
      }
      if (spot && onDrop(now.id, spot)) land(now.id, spot);
      else if (mode === 'once') end();
      else letGo();
      if (mode === 'once' && what === 'boxes') show(now.id);
    },
    // The system took the touch, so nothing was chosen.
    cancel: () => {
      if (!drag.current) return;
      if (mode === 'once') end();
      else letGo();
    },
  };
}

/** Farther than a finger moves in a tap. */
const slack = 10;

/**
 * Around a page with things that can be moved. As on the Home Screen, a tap anywhere else ends the
 * moving, and does nothing more: the button under it isn't pressed. Scrolling still works.
 */
export function TapAwayView({
  away,
  style,
  children,
}: PropsWithChildren<{ away: TapAway | null; style: ViewStyle }>) {
  const start = useRef<Point>({ x: 0, y: 0 });
  useBackKey(() => away?.end(), away !== null);
  return (
    <View
      style={style}
      onStartShouldSetResponderCapture={(event) => {
        if (!away || away.holds(event.target)) return false;
        start.current = where(event);
        return true;
      }}
      onResponderRelease={({ nativeEvent: { pageX, pageY } }) => {
        const far = Math.max(Math.abs(pageX - start.current.x), Math.abs(pageY - start.current.y));
        if (far <= slack) away?.end();
      }}>
      {children}
    </View>
  );
}

const noRoom: Record<string, Shift> = {};

const isSame = (a: Record<string, Shift>, b: Record<string, Shift>) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(
    ([id, { x, y }]) => b[id] && Math.abs(b[id].x - x) < 1 && Math.abs(b[id].y - y) < 1,
  );

const wobbleMs = 130;

/** Where a box, tab or line is on the page, and the part of it that wobbles and follows the finger. */
export function ArrangeSlot({
  id,
  arranger,
  dim,
  tab,
  fills = false,
  viewRef,
  children,
}: PropsWithChildren<{
  id: string;
  arranger: Arranger;
  dim?: boolean;
  /** A tab is small, so it turns more. */
  tab?: boolean;
  /** Takes what room is left on the page. */
  fills?: boolean;
  viewRef?: RefObject<ViewInstance | null>;
}>) {
  const styles = useStyles(makeStyles);
  const { isOn, heldId, room, offset, isBinned, register, touch, move, release, cancel } = arranger;
  const isHeld = heldId === id;
  const turn = useAnimatedNumber(0);
  const wobbles = isOn && !isHeld;
  const size = useAnimatedNumber(1);
  useEffect(() => {
    const toValue = isHeld ? 1.04 : 1;
    if (isMotionReduced()) return size.setValue(toValue);
    Animated.spring(size, { toValue, stiffness: 320, damping: 18, mass: 1, useNativeDriver: true }).start();
  }, [isHeld, size]);
  useEffect(() => {
    if (!wobbles || isMotionReduced()) return;
    // Neighbors out of step, as on the Home Screen.
    const first = id.length % 2 ? 1 : -1;
    const wobble = Animated.loop(
      Animated.sequence(
        [first, -first].map((toValue) =>
          Animated.timing(turn, { toValue, duration: wobbleMs + (id.length % 4) * 8, useNativeDriver: true }),
        ),
      ),
    );
    wobble.start();
    return () => {
      wobble.stop();
      turn.setValue(0);
    };
  }, [wobbles, id, turn]);
  const view = useCallback(
    (next: ViewInstance | null) => {
      register(id, next);
      if (viewRef) viewRef.current = next;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it only writes to a ref
    [id],
  );
  const degrees = tab ? 2 : 0.5;
  const reach = useFillRoom(fills);
  const touches = useTouchOrMouse({
    onTouchStart: touch,
    onTouchMove: move,
    onTouchEnd: release,
    onTouchCancel: cancel,
  });
  return (
    <Moving.View
      ref={view}
      collapsable={false}
      {...touches}
      style={[isHeld && styles.above, tab ? styles.grow : reach]}>
      <SlideAside
        isOn={heldId !== null}
        by={room[id]}
        follows={isHeld ? offset : undefined}
        style={styles.grow}>
        <Animated.View
          style={[
            styles.grow,
            {
              opacity: isHeld && isBinned ? 0 : dim && isOn ? 0.55 : 1,
              transform: [
                {
                  rotate: turn.interpolate({
                    inputRange: [-1, 1],
                    outputRange: [`-${degrees}deg`, `${degrees}deg`],
                  }),
                },
                { scale: size },
              ],
            },
          ]}>
          {children}
        </Animated.View>
      </SlideAside>
    </Moving.View>
  );
}

/** Stays on top of the page while its boxes can be moved. `about` says where the changes count. */
export function ArrangeBar({ about, onDone }: { about?: string; onDone: () => void }) {
  const styles = useStyles(makeStyles);
  const insets = useScreenInsets();
  return (
    <View
      style={[
        styles.bar,
        {
          paddingTop: insets.top + space.sm,
          paddingLeft: insets.left + space.lg,
          paddingRight: insets.right + space.lg,
        },
      ]}>
      <View style={styles.words}>
        <AppText>Hold and drag a box</AppText>
        {about && <AppText variant="small">{about}</AppText>}
      </View>
      <Button label="Done" accessibilityLabel="Done arranging" small onPress={onDone} />
    </View>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    above: { zIndex: 1 },
    grow: { flexGrow: 1 },
    bar: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingBottom: space.sm,
      borderBottomWidth: borderWidth,
      borderColor: colors.line,
      backgroundColor: colors.surface,
    },
    words: { flex: 1 },
  });
