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

import { dropSpot, type DropSpot, type Frame } from '@/domain/boxes';
import { isStill } from '@/state/feel';
import { borderWidth, space, useStyles, type Theme } from '@/theme';
import { useScreenInsets } from '@/theme/layout';

import { AppText } from './app-text';
import type { Slide } from './box-context';
import { Button } from './button';
import { stayMs, useMovement } from './feel';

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
  /** Where it would land. */
  spot: DropSpot | null;
  offset: Animated.ValueXY;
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
  onDrop: (id: string, spot: DropSpot) => void;
  /** A row that is dragged and scrolled sideways. */
  across?: boolean;
  /** What scrolls, when that isn't the whole screen. */
  areaRef?: RefObject<ViewInstance | null>;
  /** Boxes shut while they are moved. Tabs stay as they are. */
  what?: 'boxes' | 'tabs';
};

/**
 * Moving the boxes of a page by dragging. Nothing trades places until the finger lets go, so the
 * held box is never taken off the page, which would lose the touch.
 */
export function useArranging({
  scroller,
  place,
  onDrop,
  across = false,
  areaRef,
  what = 'boxes',
}: Options): Arranger {
  const { height } = useWindowDimensions();
  const limits = useRef<[number, number] | null>(null);
  const [mode, setMode] = useState<'once' | 'many' | null>(null);
  const isOn = mode !== null;
  const [heldId, setHeldId] = useState<string | null>(null);
  const [spot, setSpot] = useState<DropSpot | null>(null);
  const [slid, setSlid] = useState<Arranger['slid']>(null);
  const [offset] = useState(() => new Animated.ValueXY());
  const views = useRef(new Map<string, ViewInstance>());
  const frames = useRef(new Map<string, Frame>());
  const finger = useRef<Point>({ x: 0, y: 0 });
  const drag = useRef<Drag | null>(null);
  const stay = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(stay.current), []);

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
    const others = [...frames.current.values()].filter(({ id }) => id !== now.id && views.current.has(id));
    const next = dropSpot(others, now.finger, across);
    setSpot((old) => (old?.id === next?.id && old?.side === next?.side ? old : next));
  }, [offset, across, what]);

  useEffect(() => {
    if (!heldId) return;
    const timer = setInterval(() => {
      const at = drag.current?.finger[across ? 'x' : 'y'];
      if (at === undefined || drag.current?.waiting) return;
      const [first, last] = (areaRef && limits.current) ?? [0, height];
      const near = areaRef ? smallEdge : edge;
      const by = at < first + near ? -scrollStep : at > last - near ? scrollStep : 0;
      if (by)
        scroller.current?.scrollTo({ [across ? 'x' : 'y']: Math.max(0, place() + by), animated: false });
      measure();
      follow();
    }, tickMs);
    return () => clearInterval(timer);
  }, [heldId, height, scroller, place, measure, follow, across, areaRef]);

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
        scroller.current?.scrollTo({ y: Math.max(0, place() + y - 2 * edge), animated: !isStill() });
      });
    }, reopened);
  };

  const letGo = useCallback(() => {
    clearTimeout(stay.current);
    drag.current = null;
    offset.setValue({ x: 0, y: 0 });
    setHeldId(null);
    setSpot(null);
  }, [offset]);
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

  const grab = (id: string) => {
    drag.current = { id, finger: finger.current, grip: null };
    follow();
    setHeldId(id);
  };
  const start: Arranger['start'] = (id, grabs) => {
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
    spot,
    offset,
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
      setSlid(null);
      frames.current.clear();
      measure();
      drag.current = { id, finger: finger.current, grip: null, waiting: { from: finger.current, onStay } };
      setHeldId(id);
      clearTimeout(stay.current);
      stay.current = setTimeout(() => {
        letGo();
        onStay();
      }, stayMs);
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
        keep(now.id);
      }
      follow();
    },
    release: () => {
      const now = drag.current;
      if (!now) return;
      letGo();
      // Let go without moving it: the same as holding on.
      if (now.waiting) return now.waiting.onStay();
      if (spot) onDrop(now.id, spot);
      if (mode !== 'once') return;
      end();
      show(now.id);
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

const wobbleMs = 130;

/** Where a box is on the page, and the part of it that wobbles and follows the finger. */
export function Slot({
  id,
  arranger,
  dim,
  tab,
  children,
}: PropsWithChildren<{
  id: string;
  arranger: Arranger;
  dim?: boolean;
  /** A tab is small, so it turns more and the line sits closer: beside it in a row, above or below it in a strip. */
  tab?: 'row' | 'strip';
}>) {
  const styles = useStyles(makeStyles);
  const { isOn, heldId, spot, offset, register, touch, move, release, cancel } = arranger;
  const isHeld = heldId === id;
  const turn = useMovement(0);
  const wobbles = isOn && !isHeld;
  const size = useMovement(1);
  useEffect(() => {
    const toValue = isHeld ? 1.04 : 1;
    if (isStill()) return size.setValue(toValue);
    Animated.spring(size, { toValue, stiffness: 320, damping: 18, mass: 1, useNativeDriver: true }).start();
  }, [isHeld, size]);
  useEffect(() => {
    if (!wobbles || isStill()) return;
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
    (next: ViewInstance | null) => register(id, next),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it only writes to a ref
    [id],
  );
  const line = !isHeld && spot?.id === id ? spot.side : null;
  const degrees = tab ? 2 : 0.5;
  return (
    <View
      ref={view}
      collapsable={false}
      onTouchStart={touch}
      onTouchMove={move}
      onTouchEnd={release}
      onTouchCancel={cancel}
      style={[tab && styles.grow, isHeld && styles.above]}>
      {line && (
        <View
          testID="drop-line"
          pointerEvents="none"
          style={[styles.line, styles[line], tab && styles[`${tab}Line`], tab && styles[`${tab}_${line}`]]}
        />
      )}
      <Animated.View style={[tab && styles.grow, isHeld && { transform: offset.getTranslateTransform() }]}>
        <Animated.View
          style={[
            tab && styles.grow,
            {
              opacity: dim && isOn ? 0.55 : 1,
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
      </Animated.View>
    </View>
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
    line: { position: 'absolute', left: 0, right: 0, height: 4, backgroundColor: colors.text },
    before: { top: -11 },
    after: { bottom: -11 },
    grow: { flexGrow: 1 },
    stripLine: { left: 4, right: 4 },
    strip_before: { top: -4 },
    strip_after: { bottom: -4 },
    rowLine: { top: 0, bottom: 0, left: undefined, right: undefined, width: 4, height: undefined },
    row_before: { left: -4 },
    row_after: { right: -4 },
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
