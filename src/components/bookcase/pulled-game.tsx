/** The disc or cartridge taken out of an open box. Play becomes the slot it goes into. */

import { useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, type ViewInstance } from 'react-native';

import type { Holds } from '@/domain/shelves/box-kinds';
import { buzz, isMotionReduced } from '@/state/haptics';
import { play } from '@/state/sounds';
import { borderWidth, space, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { rectOf } from '@/components/ui/rect';
import { useAnimatedNumber } from '@/components/touch/motion';
import { Inside } from './disc-and-cartridge';
import type { Point } from './moving-box';

/** It is seen above the finger, and not under it. */
const above = 34;
/** So close to the slot it counts as in it. */
const reach = { over: 70, beside: 20 };
const goesInMs = 300;

type Options = {
  holds: Holds;
  picture: ReactNode;
  disc?: number;
  /** It went in. */
  onIn: () => void;
};

type Out = { at: Point; large: number; from: Point };

/** `take` begins it, with the middle of the piece and its size. `slot` goes in the place of Play while `isOut`. */
export function usePulledGame({ holds, picture, disc, onIn }: Options) {
  const [out, setOut] = useState<Out | null>(null);
  const [isNear, setIsNear] = useState(false);
  /** Where the slot cuts it off on its way in, or null. */
  const [cut, setCut] = useState<number | null>(null);
  const slot = useRef<ViewInstance>(null);
  const layer = useRef<ViewInstance>(null);
  const [offset] = useState(() => new Animated.ValueXY());
  const size = useAnimatedNumber(1);
  const isGoing = useRef(false);
  const end = () => {
    isGoing.current = false;
    setOut(null);
    setCut(null);
    setIsNear(false);
  };
  const slotRect = () => {
    const [rect, page] = [rectOf(slot.current), rectOf(layer.current)];
    return rect && { ...rect, x: rect.x - (page?.x ?? 0), y: rect.y - (page?.y ?? 0) };
  };
  return {
    isOut: out !== null,
    isNear,
    take: (at: Point, large: number, from: Point) => {
      if (isGoing.current) return;
      buzz('pick');
      play('lift');
      offset.setValue({ x: 0, y: 0 });
      size.setValue(1.04);
      setOut({ at, large, from });
    },
    move: (finger: Point) => {
      if (!out || isGoing.current) return;
      const by = { x: finger.x - out.from.x, y: finger.y - out.from.y };
      // Up from under the finger, within the first bit of the way.
      const lifted = Math.min(1, Math.hypot(by.x, by.y) / 60);
      const middle = {
        x: out.at.x + by.x + (finger.x - out.at.x - by.x) * lifted,
        y: out.at.y + by.y + (finger.y - above - out.at.y - by.y) * lifted,
      };
      const rect = slotRect();
      const half = out.large / 2;
      const isOver =
        rect !== null &&
        ((finger.y > rect.y - reach.over &&
          finger.x > rect.x - reach.beside &&
          finger.x < rect.x + rect.width + reach.beside) ||
          (middle.y + half > rect.y - 8 &&
            middle.x + half / 2 > rect.x &&
            middle.x - half / 2 < rect.x + rect.width));
      if (isOver !== isNear) {
        setIsNear(isOver);
        if (isOver) buzz('tick');
      }
      // Close to the slot it lines up with it.
      if (isOver && rect) {
        middle.x += (rect.x + rect.width / 2 - middle.x) * 0.7;
        middle.y += (rect.y - half * 0.7 - middle.y) * 0.7;
      }
      size.setValue(isOver ? 0.86 : 1.04);
      offset.setValue({ x: middle.x - out.at.x, y: middle.y - out.at.y });
    },
    /** `counts` is false when something else took the finger. */
    letGo: (counts: boolean) => {
      if (!out || isGoing.current) return;
      const rect = slotRect();
      if (isMotionReduced()) {
        end();
        if (counts && isNear) onIn();
        return;
      }
      isGoing.current = true;
      if (!counts || !isNear || !rect) {
        Animated.parallel([
          Animated.timing(offset, {
            toValue: { x: 0, y: 0 },
            duration: 180,
            easing: Easing.out(Easing.quad),
            useNativeDriver: false,
          }),
          Animated.timing(size, { toValue: 1, duration: 180, useNativeDriver: false }),
        ]).start(end);
        return;
      }
      buzz('done');
      play('drop');
      const edge = rect.y + slitAt;
      setCut(edge);
      const x = rect.x + rect.width / 2 - out.at.x;
      const to = (y: number, duration: number) =>
        Animated.timing(offset, { toValue: { x, y: y - out.at.y }, duration, useNativeDriver: false });
      Animated.sequence([
        to(edge - out.large * 0.43, goesInMs * 0.4),
        to(edge + out.large * 0.5, goesInMs * 0.6),
      ]).start(() => {
        onIn();
        end();
      });
    },
    slot: <Slot place={slot} isNear={isNear} />,
    layer: (
      <View
        ref={layer}
        collapsable={false}
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          cut !== null && { bottom: undefined, height: cut, overflow: 'hidden' },
        ]}>
        {out && (
          <Animated.View
            testID="pulled-game"
            style={{
              position: 'absolute',
              left: out.at.x - out.large / 2,
              top: out.at.y - out.large / 2,
              width: out.large,
              height: out.large,
              transform: [...offset.getTranslateTransform(), { scale: size }],
            }}>
            <Inside holds={holds} picture={picture} disc={disc} isLoose />
          </Animated.View>
        )}
      </View>
    ),
  };
}

const slitAt = 18;

/** As large as the Play button it stands in for. */
function Slot({ place, isNear }: { place: React.Ref<ViewInstance>; isNear: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      ref={place}
      collapsable={false}
      testID="play-slot"
      style={[
        styles.slot,
        { borderColor: isNear ? colors.accent : colors.line, backgroundColor: colors.surfaceRaised },
      ]}>
      <View style={[styles.slit, isNear && { borderColor: colors.accent }]} />
      <AppText variant="small" tone="onSurfaceRaised" maxFontSizeMultiplier={1}>
        Play
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { minHeight: 90, borderWidth, alignItems: 'center', justifyContent: 'center', gap: space.sm },
  slit: { width: '86%', height: 14, borderWidth: 2, borderColor: '#4b4954', backgroundColor: '#0c0b0e' },
});
