import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { buzz } from '@/state/feel';
import { describeStars } from '@/domain/game';
import { useTheme } from '@/theme';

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
export function StarSquares({ filled }: { filled: number }) {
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
    const lit = Math.max(0, Math.min(width, edge - x));
    return [
      <Rect key={`${x}/${y}`} x={x} y={y} width={width} height={1.02} fill={colors.line} opacity={0.25} />,
      lit > 0 && <Rect key={`${x}/${y}/lit`} x={x} y={y} width={lit} height={1.02} fill={colors.accent} />,
    ];
  });
}

const Star = ({ filled }: { filled: number }) => (
  <Svg width={33} height={30} viewBox={`0 0 ${starSize.width} ${starSize.height}`}>
    <StarSquares filled={filled} />
  </Svg>
);

const styles = StyleSheet.create({
  stars: { flexDirection: 'row' },
  star: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
