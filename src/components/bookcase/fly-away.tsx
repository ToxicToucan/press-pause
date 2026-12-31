/** Something that flies off the screen when a console is turned on, such as the cat that slept on it. */

import { useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import Moving, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { flyerPaths, type ConsoleArt } from '@/domain/shelves/console-art';

import { DotPicture } from './console-picture';

/** `left` is where the console stands, and `height` how high it is. Draw it last, so it passes in front of all. */
export function FlyAway({
  art,
  dot,
  left,
  height,
}: {
  art: ConsoleArt;
  dot: number;
  left: number;
  height: number;
}) {
  const { width } = useWindowDimensions();
  const { ms, frames, flies } = art.then!;
  const { from, x, y } = flies!;
  const [paths] = useState(() => flyerPaths(art));
  const [pose, setPose] = useState(-1);
  const gone = useSharedValue(0);
  const leaves = pose >= 0;
  // It has left the screen before the game opens.
  const lasts = (frames.length - from) * ms;
  useEffect(() => {
    if (leaves) gone.set(withTiming(1, { duration: lasts, easing: Easing.linear }));
  }, [gone, leaves, lasts]);
  const isGone = pose >= frames.length - from;
  useEffect(() => {
    if (isGone) return;
    const next = setTimeout(() => setPose((now) => now + 1), pose < 0 ? from * ms : ms);
    return () => clearTimeout(next);
  }, [pose, isGone, from, ms]);
  const flying = useAnimatedStyle(() => {
    // Slowly at first, and then faster.
    const at = gone.get() * gone.get();
    return {
      transform: [
        { translateX: width * 1.1 * at },
        { translateY: -dot * (22 * Math.sin(at * Math.PI * 0.8)) },
        { rotate: `${at * 540}deg` },
      ],
    };
  });
  if (!leaves || isGone) return null;
  const shape = flies!.poses[0]!;
  return (
    <Moving.View
      pointerEvents="none"
      testID="fly-away"
      style={[
        { position: 'absolute', left: left + x * dot, bottom: height - (y + shape.length) * dot },
        flying,
      ]}>
      <DotPicture paths={paths[pose % paths.length]!} wide={shape[0]!.length} high={shape.length} dot={dot} />
    </Moving.View>
  );
}
