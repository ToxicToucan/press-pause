/**
 * Moves a game from its box into the console. The clock and the path are in
 * src/domain/shelves/into-console.ts.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Moving, {
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { BoxSize } from '@/domain/shelves/bookcase';
import type { ConsoleArt } from '@/domain/shelves/console-art';
import { consoleOpens, intoAt, intoMs, lidMatrix, planInto, type Rect } from '@/domain/shelves/into-console';
import { caseSounds } from '@/domain/app/sounds';
import { buzz, isMotionReduced } from '@/state/haptics';
import { useCaseSound } from '@/state/preferences';
import { play } from '@/state/sounds';

import { twiceMs } from '@/components/touch/double-tap';
import { useWood } from './shelf-boards';
import { isWeb, SideArt, type BoxLooks } from './box';
import { frontOf } from './front-layouts';
import { Cartridge, Disc } from './disc-and-cartridge';

type Props = {
  art: ConsoleArt;
  looks: BoxLooks;
  /** Of the box on its shelf, and of an everyday case there. */
  size: BoxSize;
  caseWidth: number;
  /** Where the box is now, in the window, and whether it is open already. */
  start: Rect;
  isOpen?: boolean;
  console: Rect;
  /** The first line under the clock. */
  top?: number;
  /** For a console with a lid. */
  onLidUp?: () => void;
  /** Once, at the end. `isSkipped` after two quick taps. */
  onIn: (isSkipped: boolean) => void;
};

/** After a pause, such as the first frame, nothing jumps ahead. */
const longestFrame = 50;

/** The box opens over the console and the game goes in. It fills the window, and takes every tap meanwhile. */
export function IntoConsole({
  art,
  looks,
  size,
  caseWidth,
  start,
  isOpen = false,
  console: machine,
  top = 0,
  onLidUp,
  onIn,
}: Props) {
  const wood = useWood();
  // Worked out once at the start. The page may still move a little while it plays, and the box shouldn't
  // jump.
  const [plan] = useState(() => planInto(art, { start, size, console: machine, caseWidth, top, isOpen }));
  const [calm] = useState(isMotionReduced);
  // Everything follows from this one clock, in milliseconds. A shared value lives where the drawing is
  // done, so it stays smooth while the rest of the app is busy.
  const clock = useSharedValue(0);
  const now = useDerivedValue(() => intoAt(plan, clock.get()));
  const told = useSharedValue({ lid: false, latch: false, isDone: false });
  const isDone = useRef(false);
  const lastTap = useRef(0);
  const { opens, shuts, clickIn } = caseSounds[useCaseSound() ?? 'soft'];
  const latchAt = intoMs - clickIn.shuts;

  // It can be over in two ways, at the end or by a double tap, and may only be told once.
  const finish = (isSkipped: boolean) => {
    if (isDone.current) return;
    isDone.current = true;
    buzz('tick');
    onIn(isSkipped);
  };
  const raise = () => {
    if (!isDone.current) onLidUp?.();
  };
  const latch = () => {
    if (!isDone.current) play(shuts);
  };
  const begin = useRef(() => {
    if (calm) finish(false);
    else if (!isOpen) play(opens);
  });
  useEffect(() => begin.current(), []);
  // This runs for every picture the screen shows. What has to happen at one moment, such as a sound, is
  // remembered in `said`, or it would happen again with the next picture.
  useFrameCallback(({ timeSincePreviousFrame }) => {
    const said = { ...told.get() };
    if (calm || said.isDone) return;
    const at = clock.get() + Math.min(longestFrame, timeSincePreviousFrame ?? 16);
    clock.set(at);
    if (!said.lid && at >= consoleOpens) {
      said.lid = true;
      scheduleOnRN(raise);
    }
    if (!said.latch && at >= latchAt) {
      said.latch = true;
      scheduleOnRN(latch);
    }
    if (at >= intoMs) {
      said.isDone = true;
      scheduleOnRN(finish, false);
    }
    told.set(said);
  });

  // Four things move: the shade behind it, the box, its lid, and the disc or cartridge.
  const { box, thing, cut } = plan;
  const dim = useAnimatedStyle(() => ({ opacity: now.get().dim }));
  const shell = useAnimatedStyle(() => {
    const { x, y, scale, opacity } = now.get().box;
    return { opacity, transform: [{ translateX: x }, { translateY: y }, { scale }] };
  });
  const lid = useAnimatedStyle(() => {
    const matrix = lidMatrix(box.width, now.get().box.lid);
    return { transform: [isWeb ? { matrix3d: matrix } : { matrix }] } as unknown as ViewStyle;
  });
  // Past its edge the inside of the lid is in sight, and not the cover.
  const outside = useAnimatedStyle(() => ({ opacity: now.get().box.lid < 90 ? 1 : 0 }));
  const game = useAnimatedStyle(() => {
    const { x, y, scaleX, scaleY, turn, opacity } = now.get().thing;
    return {
      opacity,
      transform: [{ translateX: x }, { translateY: y }, { rotate: `${turn}deg` }, { scaleX }, { scaleY }],
    };
  });
  const middle = useMemo(
    () => ({
      left: box.x + (box.width - thing.width) / 2,
      top: box.y + (box.height - thing.height) / 2,
      width: thing.width,
      height: thing.height,
    }),
    [box, thing],
  );
  if (calm) return null;
  const plastic = { borderColor: looks.rim, backgroundColor: frontOf(looks.joke)?.shell ?? looks.colors[0] };
  return (
    // A double tap skips it, for a player who has seen it often.
    <Pressable
      testID="into-console"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      onPressIn={() => {
        const tapped = Date.now();
        if (tapped - lastTap.current < twiceMs) finish(true);
        lastTap.current = tapped;
      }}
      style={StyleSheet.absoluteFill}>
      <Moving.View style={[StyleSheet.absoluteFill, styles.dim, dim]} />
      <Moving.View
        style={[
          { position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height },
          shell,
        ]}>
        <View style={[StyleSheet.absoluteFill, styles.half, plastic]}>
          <View style={styles.tray} />
        </View>
      </Moving.View>
      <View pointerEvents="none" style={[styles.clip, cut === null ? { bottom: 0 } : { height: cut }]}>
        <Moving.View style={[{ position: 'absolute' }, middle, game]}>
          {art.game.what === 'disc' ? (
            <Disc left={art.game.share}>{looks.picture}</Disc>
          ) : (
            <Cartridge width={thing.width} height={thing.height} color={art.game.color}>
              {looks.picture}
            </Cartridge>
          )}
        </Moving.View>
      </View>
      <Moving.View
        pointerEvents="none"
        style={[
          { position: 'absolute', left: box.x, top: box.y, width: box.width, height: box.height },
          shell,
        ]}>
        <Moving.View style={[StyleSheet.absoluteFill, lid]}>
          <View style={[StyleSheet.absoluteFill, styles.half, plastic]}>
            <View style={[styles.tray, { backgroundColor: wood.paper }]} />
          </View>
          <Moving.View style={[StyleSheet.absoluteFill, outside]}>
            <View
              style={{
                width: size.width,
                height: size.height,
                transform: [{ scale: box.width / size.width }],
                transformOrigin: 'top left',
              }}>
              <SideArt side="front" size={size} looks={looks} />
            </View>
          </Moving.View>
        </Moving.View>
      </Moving.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: '#000000' },
  clip: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  half: { borderWidth: 2, borderRadius: 3, overflow: 'hidden' },
  tray: { flex: 1, margin: 5, backgroundColor: '#1b1a20' },
});
