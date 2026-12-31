/** Draws a console from its dots. */

import { useEffect, useState } from 'react';
import { PixelRatio, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { burnPaths, consolePaths, type ConsoleArt } from '@/domain/shelves/console-art';
import { isMotionReduced } from '@/state/haptics';

/** One whole pixel of the screen, or more, for each dot keeps the edges sharp. */
export const screenPixel = () => 1 / PixelRatio.get();

/** Something drawn as dots. Only to look at: what matters is said in words next to it. */
export function DotPicture({
  paths,
  wide,
  high,
  dot,
  style,
}: {
  paths: [string, string][];
  wide: number;
  high: number;
  dot: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={[{ width: wide * dot, height: high * dot }, style]}>
      <Svg width={wide * dot} height={high * dot} viewBox={`0 0 ${wide} ${high}`}>
        {paths.map(([color, path]) => (
          <Path key={color} fill={color} d={path} />
        ))}
      </Svg>
    </View>
  );
}

type Props = {
  art: ConsoleArt;
  /** The room it gets. It is drawn as large as whole pixels fit in there. */
  width: number;
  isOn?: boolean;
  isLidUp?: boolean;
  /** Something happens in it after it is turned on, such as a laser that burns out. Otherwise it shows how that ends. */
  burns?: boolean;
  /** With a game in it. */
  isIn?: boolean;
};

/**
 * A console drawn in dots. Each dot of the drawing covers a whole number of dots of the screen, or some
 * would come out wider than others and it would look smudged.
 */
export function ConsolePicture({
  art,
  width,
  isOn = false,
  isLidUp = false,
  burns = false,
  isIn = false,
}: Props) {
  const [wide, high] = [art.picture[0].length, art.picture.length];
  const pixel = screenPixel();
  const dot = Math.max(1, Math.floor(width / wide / pixel + 0.001)) * pixel;
  const isAfter = isIn && isOn && !isLidUp;
  return (
    <View style={{ width: wide * dot, height: high * dot }}>
      <DotPicture paths={consolePaths(art, { isOn, isLidUp, isAfter })} wide={wide} high={high} dot={dot} />
      {art.then && isAfter && <Burning key={art.system} art={art} dot={dot} plays={burns} />}
    </View>
  );
}

/**
 * What a console does after the game is in, such as smoke. It plays its few pictures once and stays on the
 * last.
 */
function Burning({ art, dot, plays }: { art: ConsoleArt; dot: number; plays: boolean }) {
  const { frames, ms, x, y, w, h } = art.then!;
  const last = frames.length - 1;
  const [frame, setFrame] = useState(() => (plays && !isMotionReduced() ? 0 : last));
  useEffect(() => {
    if (frame >= last) return;
    const next = setTimeout(() => setFrame(frame + 1), ms);
    return () => clearTimeout(next);
  }, [frame, last, ms]);
  return (
    <DotPicture
      paths={burnPaths(art, frame)}
      wide={w}
      high={h}
      dot={dot}
      style={{ position: 'absolute', left: x * dot, top: y * dot }}
    />
  );
}
