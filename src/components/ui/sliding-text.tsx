/**
 * Text on one line that may be too long. It slides by once when it comes into sight, so nothing
 * stays cut off.
 */

import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextStyle,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
import Moving, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { isMotionReduced } from '@/state/haptics';
import { queueTitle, slideNow, type Slider } from '@/state/title-queue';

import { AppText } from './app-text';

/** Slow enough to read along, in points each second. */
const speed = 42;
/** At the end, before it goes back. */
const rests = 1100;
const backMs = 380;
/** Less than a letter. */
const slack = 2;

type Props = Pick<
  React.ComponentProps<typeof AppText>,
  'variant' | 'tone' | 'bold' | 'maxFontSizeMultiplier' | 'accessibilityRole'
> & {
  children: string;
  /** What it shows at rest. One line slides sideways, more of them slide up. */
  lines?: number;
  /** Lines at rest where nothing moves, because of Reduce Motion. */
  stillLines?: number;
  /** A finger is on it, or on what it names. */
  touched?: boolean;
  /** Stays as it is, for while something else is going on. */
  holds?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

/** The same, for what stays on the screen while pages come and go under it. */
export const SlidingTextOverPages = (props: Props) => <Sliding {...props} isFocused />;

/**
 * Text that may not fit. At rest it ends in "...", as any other. Once it has come into sight it slides by
 * one time to show the rest of it, one text on the page after another, and again when it is touched.
 * VoiceOver always reads all of it.
 */
export const SlidingText = (props: Props) => <Sliding {...props} isFocused={useIsFocused()} />;

/**
 * Words that slide by once when they don't fit. The text is drawn twice: cut off to be seen at rest, and
 * whole to be measured and moved.
 */
function Sliding({
  isFocused,
  children: words,
  lines = 1,
  stillLines = lines,
  touched = false,
  holds = false,
  style,
  textStyle,
  ...text
}: Props & { isFocused: boolean }) {
  const place = useRef<ViewInstance>(null);
  const window = useWindowDimensions();
  const [room, setRoom] = useState(0);
  const [length, setLength] = useState(0);
  const [isSliding, setIsSliding] = useState(false);
  const at = useSharedValue(0);
  const isSideways = lines === 1;
  const hidden = room > 0 && length > room + slack ? Math.ceil(length - room) : 0;
  const slider = useRef<Slider>(null);

  useEffect(() => {
    if (!hidden || holds || !isFocused) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let finish: (() => void) | undefined;
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        finish = resolve;
        timers.push(setTimeout(resolve, ms));
      });
    let isGone = false;
    // It doesn't slide on its own. It waits in a queue for its turn, so only one title moves at a time.
    const mine: Slider = {
      words,
      isInSight: () =>
        new Promise((resolve) => {
          if (!place.current) return resolve(false);
          place.current.measureInWindow((x, y, width, height) =>
            resolve(
              width > 0 && x >= 0 && y >= 0 && x + width <= window.width && y + height <= window.height,
            ),
          );
        }),
      slide: async () => {
        // Lines are read one by one, so going up takes longer for the same way.
        const there = Math.max(500, (hidden / speed) * (isSideways ? 1000 : 3000));
        setIsSliding(true);
        at.set(withTiming(-hidden, { duration: there, easing: Easing.inOut(Easing.quad) }));
        await wait(there + rests);
        if (isGone) return;
        at.set(withTiming(0, { duration: backMs, easing: Easing.out(Easing.cubic) }));
        await wait(backMs);
        if (!isGone) setIsSliding(false);
      },
    };
    slider.current = mine;
    const leave = queueTitle(mine);
    return () => {
      isGone = true;
      slider.current = null;
      timers.forEach(clearTimeout);
      finish?.();
      leave();
      at.set(0);
      setIsSliding(false);
    };
  }, [hidden, holds, isFocused, words, window.width, window.height, isSideways, at]);

  useEffect(() => {
    if (touched && slider.current) slideNow(slider.current);
  }, [touched]);

  const moved = useAnimatedStyle(() => ({
    transform: [isSideways ? { translateX: at.get() } : { translateY: at.get() }],
  }));
  return (
    <View
      ref={place}
      collapsable={false}
      style={[styles.box, style]}
      onLayout={({ nativeEvent: { layout } }) => setRoom(isSideways ? layout.width : layout.height)}>
      <AppText
        {...text}
        numberOfLines={isMotionReduced() ? stillLines : lines}
        style={[textStyle, isSliding && styles.gone]}>
        {words}
      </AppText>
      {/* All of it, unseen until it slides. It is also what says how long it is. */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        pointerEvents="none"
        style={[styles.whole, isSideways && styles.sideways, !isSliding && styles.gone]}>
        <Moving.View style={moved}>
          <AppText
            {...text}
            accessibilityRole={undefined}
            numberOfLines={isSideways ? 1 : undefined}
            onLayout={({ nativeEvent: { layout } }) => setLength(isSideways ? layout.width : layout.height)}
            style={textStyle}>
            {words}
          </AppText>
        </Moving.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden' },
  // The text at rest is what gives the box its size.
  whole: { position: 'absolute', left: 0, right: 0, top: 0 },
  // Wider than any title, so it stays on one line.
  sideways: { right: undefined, width: 6000, flexDirection: 'row' },
  gone: { opacity: 0 },
});
