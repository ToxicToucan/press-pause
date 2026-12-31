/** A pin, and what it stands for. */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PropsWithChildren } from 'react';
import { Animated, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { fingerAt } from '@/components/touch/fingers';
import { useTouchOrMouse } from '@/components/touch/touch-or-mouse';
import { discoveryTypes } from '@/domain/journal/entry-kinds';
import { isAbout, placeIdsOf, type Entry } from '@/domain/journal/entry';
import { canSolve, groupOf } from '@/domain/journal/note-categories';
import type { Pin, PinTarget } from '@/domain/maps/map';
import { titleOf } from '@/domain/writing/markdown';
import type { Person } from '@/domain/world/person';
import { isInside, placePath, type Place } from '@/domain/world/place';
import { useEntries, usePeople, usePlaces } from '@/state/records';
import { buzz, isMotionReduced } from '@/state/haptics';
import { play } from '@/state/sounds';
import { useTheme } from '@/theme';
import { holdMs, useAnimatedNumber } from '@/components/touch/motion';
import { tabIcons } from '@/components/tabs/tab-icons';
import type { Bin } from '@/components/touch/trash-bin';

/** On the same 11 by 10 grid as the icons of the tabs. */
const icons = {
  ...tabIcons,
  todo: 'M1 0h9v1h-9zM1 9h9v1h-9zM1 1h1v8h-1zM9 1h1v8h-1zM7 3h1v2h-1zM6 4h1v2h-1zM5 5h1v2h-1zM4 5h1v2h-1zM3 4h1v2h-1z',
  /** Where the player is. */
  here: 'M4 0h3v3h-3zM3 4h5v3h-1v3h-3v-3h-1zM0 8h2v1h-2zM9 8h2v1h-2z',
  hidden: 'M3 0h5v1h-5zM2 1h2v3h-2zM7 1h2v3h-2zM1 4h9v6h-9z',
};
const tick = 'M6 1h1v2h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h1v1h1v1h1v-1h1v-1h1z';

export type PinIcon = keyof typeof icons;

/** What a pin says, taken from what it stands for. Hidden words were left out before they got here. */
export type PinFacts = {
  label: string;
  /** The kind of thing it is, such as a place or a locked door. */
  what: string;
  about: string;
  icon: PinIcon;
  done: boolean;
  record:
    { kind: 'place'; place: Place } | { kind: 'person'; person: Person } | { kind: 'entry'; entry: Entry };
};

type World = { places: Place[]; people: Person[]; entries: Entry[] };

const joined = (parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(' · ');

/** How many notes the player wrote about it. What still has to be done is counted by itself. */
function noteCount({ kind, id }: PinTarget, entries: Entry[]) {
  const count = entries.filter(
    (entry) =>
      entry.kind !== 'todo' &&
      !canSolve(entry) &&
      (kind === 'entry'
        ? isAbout(entry, id)
        : kind === 'person'
          ? entry.personIds.includes(id)
          : placeIdsOf(entry).includes(id)),
  ).length;
  return count > 0 && `${count} ${count === 1 ? 'note' : 'notes'}`;
}

/** The name of what a pin stands for, and how much is known about it. Null when that is gone. */
export function describePin(target: PinTarget, { places, people, entries }: World): PinFacts | null {
  // A pin only knows what it points at. Its name and picture come from there, so a character with a new
  // name has it on every map at once.
  const { kind, id } = target;
  const notes = noteCount(target, entries);
  if (kind === 'place') {
    const place = places.find((item) => item.id === id);
    if (!place) return null;
    const open = entries.filter(
      (entry) =>
        !entry.doneAt &&
        (entry.kind === 'todo' || canSolve(entry)) &&
        placeIdsOf(entry).some((at) => isInside(at, id, places)),
    ).length;
    return {
      label: place.name,
      what: 'Place',
      about: joined([placePath(place.parentId, places), open > 0 && `${open} to do`, notes]),
      icon: place.hidden.includes('name') ? 'hidden' : 'place',
      done: false,
      record: { kind, place },
    };
  }
  if (kind === 'person') {
    const person = people.find((item) => item.id === id);
    if (!person) return null;
    return {
      label: person.name,
      what: person.kind === 'group' ? 'Group' : 'Character',
      about: joined([person.status, notes]),
      icon: person.hidden.includes('name') ? 'hidden' : 'person',
      done: false,
      record: { kind, person },
    };
  }
  const entry = entries.find((item) => item.id === id);
  if (!entry) return null;
  const kinds = {
    note: { word: 'Note', icon: 'notes' },
    todo: { word: 'To-do', icon: 'todo' },
    discovery: { word: 'Note', icon: groupOf(entry) ?? 'notes' },
  } as const;
  return {
    label: titleOf(entry.text),
    what: entry.discoveryType ? discoveryTypes[entry.discoveryType] : kinds[entry.kind].word,
    about: joined([entry.needsReturn && !entry.doneAt && 'Go back', entry.place, notes]),
    icon: entry.hidden.includes('text') ? 'hidden' : kinds[entry.kind].icon,
    done: Boolean(entry.doneAt),
    record: { kind, entry },
  };
}

export type ShownPin = Pin & { facts: PinFacts };

/** Looks up what pins stand for. Null until the game has loaded. */
export function usePinFacts(gameId: string): ((pins: Pin[]) => ShownPin[]) | null {
  const places = usePlaces(gameId);
  const people = usePeople(gameId);
  const entries = useEntries(gameId);
  if (!places || !people || !entries) return null;
  const world = { places, people, entries };
  return (pins) =>
    pins.flatMap((pin) => {
      const facts = describePin(pin.target, world);
      return facts ? [{ ...pin, facts }] : [];
    });
}

/** The drawing of a pin by itself, for a list. */
export function PinGlyph({ icon }: { icon: PinIcon }) {
  const { colors } = useTheme();
  return (
    <Svg width={22} height={20} viewBox="0 0 11 10">
      <Path fill={colors.accent} d={icons[icon]} />
    </Svg>
  );
}

const plain = 30;
const large = 38;
/** Below the box, down to the tip. */
const tail = 8;
/** A finger needs more room than the drawing. */
const touch = 44;

type Look = { icon: PinIcon; selected?: boolean; done?: boolean };

/** A solid box with a point under it, so it reads on any picture and in every theme. */
function Drawing({ icon, selected = false, done = false }: Look) {
  const { colors, dark } = useTheme();
  const size = selected ? large : plain;
  const height = size + tail;
  const side = size / 2 - 8;
  const fill = selected ? colors.accent : colors.surface;
  const ink = selected ? colors.onAccent : done || icon === 'hidden' ? colors.textMuted : colors.text;
  const rim = dark ? '#000000' : colors.text;
  return (
    <View style={{ width: size, height }}>
      <Svg width={size} height={height} viewBox={`0 0 ${size} ${height}`}>
        <Path
          fill={rim}
          d={`M0 0h${size}v${size}h-${side}v2h-2v2h-2v2h-2v2h-4v-2h-2v-2h-2v-2h-2v-2h-${side}z`}
        />
        <Path
          fill={fill}
          d={`M2 2h${size - 4}v${size - 4}h-${side}v2h-2v2h-2v2h-4v-2h-2v-2h-2v-2h-${side}z`}
        />
      </Svg>
      <Svg
        width={22}
        height={20}
        viewBox="0 0 11 10"
        style={{ position: 'absolute', left: size / 2 - 11, top: size / 2 - 10 }}>
        <Path fill={ink} d={icons[icon]} />
      </Svg>
      {done && (
        <View style={[styles.tick, { backgroundColor: colors.surface, borderColor: rim }]}>
          <Svg width={14} height={14} viewBox="0 0 7 7">
            <Path fill={colors.text} d={tick} />
          </Svg>
        </View>
      )}
    </View>
  );
}

type Place2D = { x: number; y: number };

/** A drawing whose tip is at a point. It takes no touches. */
export function PinMark({ x, y, ...look }: Place2D & Look) {
  const size = look.selected ? large : plain;
  return (
    <View
      pointerEvents="none"
      style={[styles.pin, look.selected && styles.front, { left: x - size / 2, top: y - size - tail }]}>
      <Drawing {...look} />
    </View>
  );
}

/** A finger that holds still moves this much anyway. */
const steady = 8;
/** Saving a new spot never takes this long, unless it fails. */
const longestSave = 500;

type ButtonProps = Place2D & {
  pin: Place2D & { facts: Omit<PinFacts, 'record'> };
  selected: boolean;
  onPress: () => void;
  /** Dragged this far, in points of the screen. */
  onMove: (by: Place2D) => void;
  /** Dropped in the trash bin, which the page draws. */
  onTakeOff: () => void;
  bin?: Bin;
};

/** A pin that opens what it stands for. As on the Home Screen, a held one grows and goes with the finger. */
export function PinButton(props: ButtonProps) {
  const { pin, x, y, selected, onPress, onMove, onTakeOff, bin } = props;
  const { facts, ...spot } = pin;
  const [offset] = useState(() => new Animated.ValueXY());
  const [isLifted, setLifted] = useState(false);
  const drag = useRef({ isLifted: false, from: { x: 0, y: 0 }, by: { x: 0, y: 0 } });
  const landing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const settle = useCallback(() => {
    clearTimeout(landing.current);
    offset.setValue({ x: 0, y: 0 });
  }, [offset]);
  // What was dropped waits where it is until the map has it there.
  useLayoutEffect(settle, [settle, spot.x, spot.y]);
  useEffect(() => () => clearTimeout(landing.current), []);

  const letGo = () => {
    drag.current.isLifted = false;
    setLifted(false);
  };
  const size = selected ? large : plain;
  const extra = Math.max(0, (touch - size) / 2);
  const touches = useTouchOrMouse({
    onTouchStart: (event: GestureResponderEvent) => {
      drag.current = { isLifted: false, from: fingerAt(event), by: { x: 0, y: 0 } };
    },
    onTouchMove: (event: GestureResponderEvent) => {
      const { isLifted: isHeld, from } = drag.current;
      const to = fingerAt(event);
      // Before it is lifted, the drag starts from wherever the finger is.
      if (!isHeld) return void (drag.current.from = to);
      drag.current.by = { x: to.x - from.x, y: to.y - from.y };
      offset.setValue(drag.current.by);
      // A finger that holds still hasn't moved anything yet.
      const { x: right, y: down } = drag.current.by;
      if (bin?.get().shown || Math.hypot(right, down) >= steady) {
        bin?.follow(to, { label: 'Take off', onDrop: onTakeOff });
      }
    },
    onTouchEnd: () => {
      const { isLifted: isHeld, by } = drag.current;
      if (!isHeld) return;
      letGo();
      // It waits on the bin until it is off the map.
      landing.current = setTimeout(settle, longestSave);
      if (bin?.drop()) return;
      if (Math.hypot(by.x, by.y) < steady) {
        settle();
        return onPress();
      }
      buzz('tick');
      play('drop');
      onMove(by);
    },
    onTouchCancel: () => {
      letGo();
      bin?.close();
      settle();
    },
  });
  return (
    <Animated.View
      {...touches}
      style={[
        styles.pin,
        { left: x - size / 2, top: y - size - tail, transform: offset.getTranslateTransform() },
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[facts.label, facts.what, facts.about, facts.done && 'Finished']
          .filter(Boolean)
          .join('. ')}
        accessibilityHint="Hold and drag it to move it"
        accessibilityState={{ selected }}
        hitSlop={{ left: extra, right: extra, top: extra }}
        onPress={onPress}
        delayLongPress={holdMs}
        onLongPress={() => {
          buzz('hold');
          play('lift');
          drag.current.isLifted = true;
          setLifted(true);
        }}
        // From the tip, so it still points at the same spot.
        style={isLifted && { transform: [{ scale: 1.35 }], transformOrigin: 'bottom' }}>
        <Drawing icon={facts.icon} done={facts.done} selected={selected || isLifted} />
      </Pressable>
    </Animated.View>
  );
}

/** Time for the page over the map to get out of the way. */
export const underPage = 350;

/** Holds a pin, and lets a new one fall into its place with a little bounce. */
export function PinDrop({
  isNew,
  wait,
  selected,
  children,
}: PropsWithChildren<{ isNew: boolean; wait: number; selected: boolean }>) {
  const [start] = useState(() => (isNew && !isMotionReduced() ? 0 : 1));
  const there = useAnimatedNumber(start);
  useEffect(() => {
    if (!isNew) return;
    const fall = Animated.sequence([
      Animated.delay(wait),
      Animated.spring(there, { toValue: 1, stiffness: 340, damping: 13, mass: 1, useNativeDriver: true }),
    ]);
    if (start === 0) fall.start();
    // As it touches the map, and not once the bounce is over.
    const land = setTimeout(
      () => {
        buzz('tick');
        play('drop');
      },
      start === 0 ? wait + 110 : 0,
    );
    return () => {
      clearTimeout(land);
      fall.stop();
    };
    // Only when it first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        StyleSheet.absoluteFill,
        selected && styles.front,
        {
          opacity: there.interpolate({ inputRange: [0, 0.15], outputRange: [0, 1], extrapolate: 'clamp' }),
          transform: [{ translateY: there.interpolate({ inputRange: [0, 1], outputRange: [-44, 0] }) }],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pin: { position: 'absolute' },
  front: { zIndex: 1 },
  tick: { position: 'absolute', top: -6, right: -6, borderWidth: 2 },
});
