/** Draws stars, also partly filled ones. */

import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { G, Rect } from 'react-native-svg';

import { buzz } from '@/state/haptics';
import { describePercent, describeStars, starsOf, type Rating } from '@/domain/games/score';
import { readableOnBlack } from '@/domain/app/glance';
import { useCoverPercent } from '@/state/preferences';
import { borderWidth, useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import { useBoxZoom } from '@/components/bookcase/zoom';

type Props = {
  /** Any share of them, such as 4.35. */
  value: number | null;
  onChange: (stars: number | null) => void;
  /** What the stars are for, when there is more than one row of them. */
  about?: string;
  /** For a row they share with buttons. */
  small?: boolean;
};

/** How much of this star is lit, from 0 to 1. */
export const filledOf = (value: number | null, star: number) =>
  Math.max(0, Math.min(1, (value ?? 0) - star + 1));

/** Five stars to tap. The same one again gives half, and once more clears it. */
export function Stars({ value, onChange, about, small }: Props) {
  return (
    <View style={small ? styles.few : styles.stars}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Pressable
          key={star}
          accessibilityRole="button"
          accessibilityLabel={[about, describeStars({ score: star * 20 })].filter(Boolean).join(', ')}
          accessibilityHint="Tap the same star again for half, and once more to clear"
          accessibilityState={{
            selected: value !== null && Math.ceil(value) === star,
          }}
          onPress={() => {
            buzz('pick');
            onChange(value === star ? star - 0.5 : value === star - 0.5 ? null : star);
          }}
          style={[styles.star, small && styles.narrow]}>
          <Star filled={filledOf(value, star)} width={small ? 25 : 33} />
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

const Star = ({ filled, width }: { filled: number; width: number }) => (
  <Svg width={width} height={(width * 10) / 11} viewBox={`0 0 ${starSize.width} ${starSize.height}`}>
    <StarSquares filled={filled} />
  </Svg>
);

/** From the start of one small star to the next. */
const step = starSize.width + 3;
const rowWidth = step * 5 - 3;
export const starStripHeight = 20;

/**
 * The player's rating along the bottom of a cover, on black so it reads on any picture. It is stars, or
 * a percentage when the player wants that, with a star before it so it isn't taken for progress.
 */
export function CoverRating({ rating }: { rating: Rating }) {
  const { colors, type } = useTheme();
  const zoom = useBoxZoom();
  const inPercent = useCoverPercent();
  // The strip is always black, so a dark theme color is made light enough to be seen on it.
  const lit = readableOnBlack(colors.accent, colors.onAccent, colors.surface);
  const strip = zoom > 1 && { height: starStripHeight * zoom };
  if (inPercent) {
    return (
      <View accessible={false} testID="percent-strip" style={[styles.strip, styles.percent, strip]}>
        <Svg
          width={starSize.width * zoom}
          height={starSize.height * zoom}
          viewBox={`0 0 ${starSize.width} ${starSize.height}`}>
          <StarSquares filled={1} lit={lit} />
        </Svg>
        {/* The strip can't grow, or it would hide the picture. */}
        <AppText
          variant="small"
          maxFontSizeMultiplier={1}
          numberOfLines={1}
          style={[
            styles.number,
            zoom > 1 && { fontSize: type.small.fontSize * zoom, lineHeight: starStripHeight * zoom },
          ]}>
          {describePercent(rating)}
        </AppText>
      </View>
    );
  }
  const value = starsOf(rating);
  return (
    <View accessible={false} testID="star-strip" style={[styles.strip, strip]}>
      <Svg width="100%" height={starSize.height * zoom} viewBox={`0 0 ${rowWidth} ${starSize.height}`}>
        {[1, 2, 3, 4, 5].map((star) => (
          <G key={star} transform={`translate(${(star - 1) * step} 0)`}>
            <StarSquares filled={filledOf(value, star)} lit={lit} unlit="#ffffff" />
          </G>
        ))}
      </Svg>
    </View>
  );
}

/** What VoiceOver says for the rating on a cover. */
export function useSayRating() {
  const inPercent = useCoverPercent();
  return (rating: Rating) => (inPercent ? `rated ${describePercent(rating)}` : describeStars(rating));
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

/** How narrow a star to tap can get. */
const leastStar = 34;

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
  percent: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  number: { color: '#ffffff' },
  // Closer together when the words beside them need the room.
  stars: { flexDirection: 'row', flexGrow: 1, flexBasis: 5 * leastStar },
  few: { flexDirection: 'row' },
  narrow: { flexGrow: 0, width: 30, flexBasis: 30 },
  star: {
    flexGrow: 1,
    flexBasis: leastStar,
    maxWidth: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
