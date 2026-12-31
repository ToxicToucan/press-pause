/** What is under a box that is held up: Play, Flip it and the other buttons. */

import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import {
  boxMatrix,
  lidMatrix,
  roomSeen,
  sideMatrix,
  type BoxSize,
  type Matrix,
} from '@/domain/shelves/bookcase';
import type { Game } from '@/domain/games/game';
import { stateOf } from '@/domain/games/kinds';
import { caseSounds } from '@/domain/app/sounds';
import { buzz, isMotionReduced } from '@/state/haptics';
import { useCaseSound, useConsoleJokes } from '@/state/preferences';
import { play } from '@/state/sounds';
import { borderWidth, space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import type { Rect } from '@/components/ui/rect';
import { IconButton } from '@/components/ui/icon-button';
import { TagIcon } from '@/components/library/status-tag';
import { sameSpot, twiceMs } from '@/components/touch/double-tap';
import type { Point } from './moving-box';
import { boxKinds } from '@/domain/shelves/box-kinds';
import { meant } from './back-swipes';
import type { BoxLooks } from './box';
import { consoleOf } from './console-of-game';
import { usePulledGame } from './pulled-game';
import { putBackHeight, usePutBack } from './put-back';
import { SmallBack, SmallConsole, SmallPicture, smallHeight } from './small-pictures';
import { asideFor, bookletPart, restYaw, trayRoom, type Grip, type HeldUp } from './up-close-box';

/** A finger that went this far turns the box, and is no tap any more. */
const turnsAt = 7;
const longTapMs = 500;
/** Degrees for each point. */
const [turnBy, tipBy, mostTip] = [0.55, 0.4, 55];

/** Its spine faces the player between these, in degrees. */
const spineSeen = { from: 55, to: 125 };

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

/** Whether it is held with its spine in front. Then it goes back to its shelf like that. */
export function showsSpine({ turn, lid }: Grip): boolean {
  const yaw = (((restYaw(lid) + turn) % 360) + 360) % 360;
  return !lid && turn !== 0 && yaw > spineSeen.from && yaw < spineSeen.to;
}

export type AboutBin = { label: string; title: string; words: string; onConfirm: () => void };

type Props = {
  game: Game;
  size: BoxSize;
  heldUp: HeldUp;
  grip: SharedValue<Grip>;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  /** The tap that took it off its shelf. Another one there soon goes to its back. */
  born: { at: Point; time: number };
  /** The room without the clock and the edges. */
  room: { x: number; y: number; width: number; height: number };
  bin: AboutBin;
  /** Undefined at the end of its shelf. */
  onBefore?: () => void;
  onAfter?: () => void;
  onPlay: () => void;
  /** Without waiting for anything to move. */
  onStraight: () => void;
  onBack: () => void;
  /** The booklet, from where it lies in the lid. Without a manual it asks for one. */
  onBooklet: (from: Rect) => void;
  hasManual: boolean;
  onClose: () => void;
  looks: Pick<BoxLooks, 'picture' | 'joke' | 'kind'>;
  /** The disc or cartridge is out of its box, or in it again. */
  onOut: (isOut: boolean) => void;
};

/**
 * What can be done with a box that is held up. A finger only turns it, however far it goes, and it stays like that. A tap
 * opens or shuts it, on the disc or cartridge too: that one was too easy to hit when it still played the
 * game. Two quick ones play it. Everything has a button too.
 */
export function HeldUpControls({
  game,
  size,
  heldUp,
  grip,
  isOpen,
  setIsOpen,
  born,
  room,
  bin,
  hasManual,
  looks,
  ...on
}: Props) {
  const { title } = game;
  const { colors } = useTheme();
  const hasPutBack = usePutBack();
  const { opens, shuts } = caseSounds[useCaseSound() ?? 'soft'];
  const [asks, setAsks] = useState(false);
  const { holds } = boxKinds[looks.kind];
  const art = consoleOf(game, useConsoleJokes());
  const pulled = usePulledGame({
    holds,
    picture: looks.picture,
    disc: looks.joke?.disc,
    onIn: () => on.onStraight(),
  });
  const { isOut } = pulled;
  const { onOut } = on;
  useEffect(() => onOut(isOut), [onOut, isOut]);
  /** Everything around the box fades while that is pulled down. */
  const [pulls] = useState(() => new Animated.Value(0));
  const [shown] = useState(() => new Animated.Value(isMotionReduced() ? 1 : 0));
  useEffect(() => {
    const comes = Animated.timing(shown, { toValue: 1, duration: 180, delay: 90, useNativeDriver: true });
    comes.start();
    return () => comes.stop();
  }, [shown]);
  const from = useRef<{
    x: number;
    y: number;
    time: number;
    turn: number;
    tip: number;
    /** Above the box, where a finger pulls it down, or on the disc or cartridge in it. */
    on: 'above' | 'game' | null;
    does: 'turn' | 'pull' | 'take' | null;
    last: { y: number; time: number };
    speed: number;
  } | null>(null);
  const tapped = useRef({ x: 0, y: 0, time: 0 });

  const lift = () => {
    const { turn, tip } = grip.get();
    const lid = isOpen ? 0 : 1;
    const yaw = restYaw(1 - lid) + turn;
    const around = 360 * Math.round(yaw / 360);
    // Seen from behind it turns to its front first.
    const isBehind = lid === 1 && Math.abs(yaw - around - 20) > 62;
    grip.set({
      turn: isBehind ? around : yaw - restYaw(lid),
      tip: lid ? clamp(tip, -18, 18) : tip,
      lid,
      isHeld: false,
      pull: 0,
      slide: 0,
    });
    setIsOpen(lid === 1);
    buzz(lid ? 'tick' : 'pick');
    play(lid ? opens : shuts);
  };
  /** The box as it is held now. */
  const held = () => {
    const { turn, tip, lid } = grip.get();
    const large = lid ? heldUp.openSize : heldUp.size;
    const box = boxMatrix(size, { yaw: restYaw(lid) + turn, roll: 0, lean: 0, tip });
    const middle = { x: heldUp.middle.x + size.width * large * asideFor * lid, y: heldUp.middle.y };
    return { box, lid, large, middle };
  };
  const bookletSeen = (box: Matrix) =>
    roomSeen(lidMatrix(box, size, 1, true), size.width * bookletPart.width, size.height * bookletPart.height);
  const takeBooklet = () => {
    const { box, large, middle } = held();
    const { left, right, top, bottom } = bookletSeen(box);
    buzz('pick');
    on.onBooklet({
      x: middle.x + left * large,
      y: middle.y + top * large,
      width: (right - left) * large,
      height: (bottom - top) * large,
    });
  };
  /** What is at a point of the window. */
  const under = ({ x, y }: Point): 'booklet' | 'game' | 'box' | null => {
    const { box, lid, large, middle } = held();
    const at = { x: (x - middle.x) / large, y: (y - middle.y) / large };
    const isIn = (seen: ReturnType<typeof roomSeen>, more = 0) =>
      at.x > seen.left - more &&
      at.x < seen.right + more &&
      at.y > seen.top - more &&
      at.y < seen.bottom + more;
    const front = sideMatrix(box, 'front', size);
    if (lid && hasManual && isIn(bookletSeen(box))) return 'booklet';
    const room = trayRoom(size);
    if (lid && looks.joke?.disc !== 0 && isIn(roomSeen(front, room, room))) return 'game';
    const pieces = [
      roomSeen(front, size.width, size.height),
      roomSeen(sideMatrix(box, 'back', size), size.width, size.height),
      ...(lid ? [roomSeen(lidMatrix(box, size, 1, false), size.width, size.height)] : []),
    ];
    return pieces.some((piece) => isIn(piece, 3)) ? 'box' : null;
  };
  const tap = (at: Point) => {
    const now = Date.now();
    const isNear = (one: Point) => Math.hypot(at.x - one.x, at.y - one.y) < sameSpot;
    if (asks) return setAsks(false);
    if (now - born.time < twiceMs && isNear(born.at)) return on.onBack();
    if (now - tapped.current.time < twiceMs && isNear(tapped.current)) return on.onStraight();
    const what = under(at);
    if (what === null) return on.onClose();
    tapped.current = { ...at, time: now };
    if (what === 'booklet') takeBooklet();
    else lift();
  };
  /** Nothing pulls on it any more. */
  const settle = () => {
    grip.set({ ...grip.get(), isHeld: false, pull: 0 });
    Animated.timing(pulls, { toValue: 0, duration: 140, useNativeDriver: true }).start();
  };
  const touch = {
    onStartShouldSetResponder: () => true,
    onResponderGrant: ({ nativeEvent: { pageX: x, pageY: y } }: GestureResponderEvent) => {
      const { turn, tip } = grip.get();
      const { large, middle } = held();
      const what = under({ x, y });
      const isAbove = what === null && y < middle.y - (size.height * large) / 2;
      const time = Date.now();
      from.current = {
        x,
        y,
        time,
        turn,
        tip,
        on: isAbove ? 'above' : what === 'game' ? 'game' : null,
        does: null,
        last: { y, time },
        speed: 0,
      };
    },
    onResponderMove: ({ nativeEvent: { pageX: x, pageY: y } }: GestureResponderEvent) => {
      const start = from.current;
      if (!start) return;
      if (!start.does) {
        const [dx, dy] = [x - start.x, y - start.y];
        if (Math.hypot(dx, dy) < turnsAt) return;
        start.does =
          start.on === 'above' && dy > Math.abs(dx) ? 'pull' : start.on === 'game' ? 'take' : 'turn';
        if (start.does === 'take') {
          const { large, middle } = held();
          pulled.take(middle, trayRoom(size) * large, { x: start.x, y: start.y });
          return;
        }
        // It begins right there, without a jump.
        Object.assign(start, { x, y });
      }
      if (start.does === 'take') return pulled.move({ x, y });
      if (start.does === 'pull') {
        const now = Date.now();
        const pull = Math.max(0, y - start.y);
        start.speed = start.speed * 0.6 + (0.4 * (y - start.last.y)) / Math.max(1, now - start.last.time);
        start.last = { y, time: now };
        pulls.setValue(pull);
        return grip.set({ ...grip.get(), pull, isHeld: true });
      }
      const { lid } = grip.get();
      let turn = start.turn + (x - start.x) * turnBy;
      if (lid) {
        // Its lid would be in the way from behind.
        const around = 360 * Math.round(turn / 360);
        turn = clamp(turn, around - 70, around + 60);
      }
      grip.set({
        ...grip.get(),
        turn,
        tip: clamp(start.tip - (y - start.y) * tipBy, -mostTip, mostTip),
        isHeld: true,
      });
    },
    onResponderTerminationRequest: () => false,
    onResponderRelease: ({ nativeEvent: { pageX: x, pageY: y } }: GestureResponderEvent) => {
      const start = from.current;
      from.current = null;
      if (start?.does === 'take') return pulled.letGo(true);
      const { pull } = grip.get();
      settle();
      if (start?.does === 'pull') {
        if (pull > meant.pull || (pull > meant.little && start.speed > meant.speed)) on.onClose();
        return;
      }
      if (start && !start.does && Date.now() - start.time < longTapMs) tap({ x, y });
    },
    onResponderTerminate: () => {
      if (from.current?.does === 'take') pulled.letGo(false);
      from.current = null;
      settle();
    },
  };
  const seen = pulls.interpolate({ inputRange: [0, 110], outputRange: [1, 0], extrapolate: 'clamp' });
  const about = [stateOf(game), game.platform, game.releaseYear].filter(Boolean).join(' - ');
  return (
    <>
      <View
        testID="held-up"
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Box of ${title}`}
        accessibilityState={{ expanded: isOpen }}
        accessibilityHint={isOpen ? 'Shuts it' : 'Opens it'}
        onAccessibilityTap={lift}
        style={StyleSheet.absoluteFill}
        {...touch}
      />
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.all,
          {
            left: room.x,
            top: room.y,
            width: room.width,
            height: room.height,
            opacity: Animated.multiply(shown, seen),
          },
        ]}>
        <View pointerEvents="box-none" style={[styles.top, hasPutBack && { marginTop: putBackHeight }]}>
          <View style={styles.name} pointerEvents="none">
            <AppText variant="cardTitle" numberOfLines={2} maxFontSizeMultiplier={1.5} style={styles.white}>
              {title}
            </AppText>
            <View accessible accessibilityLabel={about} style={styles.about}>
              <TagIcon state={game.playState} color="#ffffff" size={22} />
              <AppText variant="small" numberOfLines={1} style={[styles.white, styles.shrinks]}>
                {about}
              </AppText>
            </View>
          </View>
          <View
            style={[
              styles.corner, // In one line with Put back.
              hasPutBack && { marginTop: -putBackHeight - space.md },
            ]}>
            <IconButton icon="bin" label={bin.label} onPress={() => setAsks(true)} />
            {isOpen && (
              <View pointerEvents="box-none" style={styles.manual}>
                <Button
                  label={hasManual ? 'Manual' : '+ Manual'}
                  kind="quiet"
                  small
                  largest={1}
                  accessibilityHint={hasManual ? 'Opens it where you stopped' : 'Adds one to the case'}
                  onPress={takeBooklet}
                />
              </View>
            )}
          </View>
        </View>
        <View pointerEvents="box-none" style={styles.keys}>
          {on.onBefore ? (
            <IconButton icon="back" label="Game before" onPress={on.onBefore} />
          ) : (
            <View style={styles.none} />
          )}
          <View style={styles.key}>
            {isOut ? (
              pulled.slot
            ) : (
              <Button
                label="Play"
                small
                largest={1}
                accessibilityLabel={`Play ${title}`}
                accessibilityHint="Opens its page"
                over={
                  <SmallPicture>
                    <SmallConsole art={art} width={60} />
                  </SmallPicture>
                }
                onPress={on.onPlay}
              />
            )}
          </View>
          <View style={styles.key}>
            <Button
              label="Flip it"
              small
              largest={1}
              kind="quiet"
              over={<SmallBack game={game} height={smallHeight} />}
              accessibilityLabel="Flip it to the back of the box"
              onPress={on.onBack}
            />
          </View>
          {on.onAfter ? (
            <IconButton icon="forward" label="Next game" onPress={on.onAfter} />
          ) : (
            <View style={styles.none} />
          )}
        </View>
      </Animated.View>
      {pulled.layer}
      {asks && (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.asks]}>
          <View
            accessibilityViewIsModal
            style={[styles.sure, { backgroundColor: colors.surface, borderColor: colors.line }]}>
            <AppText variant="label">{bin.title}</AppText>
            <AppText>{bin.words}</AppText>
            <View style={styles.answers}>
              <View style={styles.key}>
                <Button label="Keep it" kind="quiet" onPress={() => setAsks(false)} />
              </View>
              <View style={styles.key}>
                <Button label={bin.label} onPress={bin.onConfirm} />
              </View>
            </View>
          </View>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  all: { position: 'absolute', justifyContent: 'space-between', padding: space.sm },
  top: { flexDirection: 'row', gap: space.sm },
  name: { flex: 1, gap: space.xs },
  about: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrinks: { flexShrink: 1 },
  white: { color: '#ffffff' },
  corner: { gap: space.sm },
  // Under the two others, without taking room from the name. The width is room for its words on one line:
  // without it, an iPhone gives it only the width of the buttons above and breaks the word.
  manual: {
    position: 'absolute',
    top: '100%',
    right: 0,
    width: 160,
    alignItems: 'flex-end',
    marginTop: space.sm,
  },
  keys: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  key: { flex: 1 },
  // Its place is kept, so the others don't move.
  none: { width: 46 },
  asks: { alignItems: 'center', justifyContent: 'center', padding: space.lg },
  sure: { width: '100%', maxWidth: 380, borderWidth, padding: space.lg, gap: space.md },
  answers: { flexDirection: 'row', gap: space.sm },
});
