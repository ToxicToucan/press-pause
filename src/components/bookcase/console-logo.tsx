/** Draws the made-up logo of a console. */

import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { ConsoleJoke } from '@/domain/shelves/console-names';

import baked from '../../../assets/console-logos.json';
import type { BoxLooks } from './box';

type Shape = {
  d: string;
  at?: number[];
  fill?: string;
  stroke?: string;
  wide?: number;
  evenOdd?: boolean;
  opacity?: number;
};
type Logo = { width: number; height: number; shapes: Shape[] };
const logos = baked.logos as Record<string, Logo>;
const shortLogos = baked.shortLogos as Record<string, Logo>;

/** Whether there is a drawing for it. A test asks for each. */
export const hasLogo = (name: string) => Object.hasOwn(logos, name);

type Props = {
  joke: ConsoleJoke;
  colors: BoxLooks['colors'];
  /** One of the two. The other follows. */
  height?: number;
  width?: number;
  /** The short one, where there is one, for a small spot. */
  isShort?: boolean;
};

/** The joke logo of a console, on paper in the colors of the box. */
export function ConsoleLogo({ joke, colors: [, bright, light, dark], height, width, isShort }: Props) {
  const logo = (isShort && shortLogos[joke.logo]) || logos[joke.logo];
  if (!logo) return null;
  const inks: Record<string, string> = { ink: dark, paper: light, accent: bright };
  const inked = (color?: string) => (color ? (inks[color] ?? color) : undefined);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={joke.name}
      style={{ backgroundColor: light, height, width, aspectRatio: logo.width / logo.height }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${logo.width} ${logo.height}`}>
        {logo.shapes.map(({ d, at, fill, stroke, wide, evenOdd, opacity }, index) => (
          <Path
            key={index}
            d={d}
            transform={at && `matrix(${at.join(' ')})`}
            fill={inked(fill) ?? 'none'}
            fillRule={evenOdd ? 'evenodd' : 'nonzero'}
            stroke={inked(stroke)}
            strokeWidth={wide}
            opacity={opacity}
          />
        ))}
      </Svg>
    </View>
  );
}
