import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { G, Rect } from 'react-native-svg';

import { buzz } from '@/state/feel';
import { describeStars } from '@/domain/game';
import { readableOnBlack } from '@/domain/glance';
import { borderWidth, useTheme } from '@/theme';

type Props = {
  value: number | null;
  onChange: (stars: number | null) => void;
  /** What the stars are for, when there is more than one row of them. */
  about?: string;
};

/** How much of this star is lit, from 0 to 1. */
export const filledOf = (value: number | null, star: number) =>
  Math.max(0, Math.min(1, (value ?? 0) - star + 1));

/** Five stars to tap. The same one again gives half, and once more clears it. */
export function Stars({ value, onChange, about }: Props) {
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Pressable
          key={star}
          accessibilityRole="button"
          accessibilityLabel={about ? `${about}, ${describeStars(star)}` : describeStars(star)}
          accessibilityHint="Tap the same star again for half, and once more to clear"
          accessibilityState={{
            selected: value !== null && Math.ceil(value) === star,
          }}
          onPress={() => {
            buzz('pick');
            onChange(value === star ? star - 0.5 : value === star - 0.5 ? null : star);
          }}
          style={styles.star}>
          <Star filled={filledOf(value, star)} />
        </Pressable>
      ))}
    </View>
  );
}

/** Rows of a star in squares: where each one starts and how long it is. */
const starRows = [
  [5, 1],
  [5, 1],
  [4, 3],
  [0, 11],
  [1, 9],
  [2, 7],
  [2, 7],
  [1, 9],
  [1, 3],
  [0, 2],
] as const;

/** How wide and high a star is, in its own squares. */
export const starSize = { width: 11, height: 10 };

/** One star as squares, to go inside a drawing. `filled` runs from 0 to 1. */
export function StarSquares({ filled, lit, unlit }: { filled: number; lit?: string; unlit?: string }) {
  const { colors } = useTheme();
  const edge = filled * 11;
  // The last two rows are the two feet, so they are drawn twice.
  const parts = starRows.flatMap(([x, width], y) =>
    y < 8
      ? [{ x, y, width }]
      : [
          { x, y, width },
          { x: 11 - x - width, y, width },
        ],
  );
  return parts.map(({ x, y, width }) => {
    const bright = Math.max(0, Math.min(width, edge - x));
    return [
      <Rect
        key={`${x}/${y}`}
        x={x}
        y={y}
        width={width}
        height={1.02}
        fill={unlit ?? colors.line}
        opacity={0.25}
      />,
      bright > 0 && (
        <Rect key={`${x}/${y}/lit`} x={x} y={y} width={bright} height={1.02} fill={lit ?? colors.accent} />
      ),
    ];
  });
}

const Star = ({ filled }: { filled: number }) => (
  <Svg width={33} height={30} viewBox={`0 0 ${starSize.width} ${starSize.height}`}>
    <StarSquares filled={filled} />
  </Svg>
);

/** From the start of one small star to the next. */
const step = starSize.width + 3;
const rowWidth = step * 5 - 3;
export const starStripHeight = 20;

/** The player's rating along the bottom of a cover, on black so it reads on any picture. */
export function StarStrip({ value }: { value: number }) {
  const { colors } = useTheme();
  return (
    <View accessible={false} testID="star-strip" style={styles.strip}>
      <Svg width="100%" height={starSize.height} viewBox={`0 0 ${rowWidth} ${starSize.height}`}>
        {[1, 2, 3, 4, 5].map((star) => (
          <G key={star} transform={`translate(${(star - 1) * step} 0)`}>
            <StarSquares
              filled={filledOf(value, star)}
              lit={readableOnBlack(colors.accent, colors.onAccent, colors.surface)}
              unlit="#ffffff"
            />
          </G>
        ))}
      </Svg>
    </View>
  );
}

/** The player's rating under a title in a list. The line it is on says it in words. */
export const SmallStars = ({ value }: { value: number }) => (
  <Svg width={rowWidth} height={starSize.height + 4} viewBox={`0 -4 ${rowWidth} ${starSize.height + 4}`}>
    {[1, 2, 3, 4, 5].map((star) => (
      <G key={star} transform={`translate(${(star - 1) * step} 0)`}>
        <StarSquares filled={filledOf(value, star)} />
      </G>
    ))}
  </Svg>
);

const styles = StyleSheet.create({
  strip: {
    position: 'absolute',
    left: borderWidth,
    right: borderWidth,
    bottom: borderWidth,
    height: starStripHeight,
    justifyContent: 'center',
    paddingHorizontal: 4,
    backgroundColor: '#000000e0',
  },
  stars: { flexDirection: 'row' },
  star: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
