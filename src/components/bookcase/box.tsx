import { memo, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import {
  boxMatrix,
  isSeen,
  sideMatrix,
  sides,
  sideSize,
  stances,
  type BoxSize,
  type Matrix,
  type Side,
} from '@/domain/bookcase';
import type { Pose } from '@/domain/shelf';

import { AppText } from '../app-text';

/** Everything the bookcase knows about what stands in it. */
export type BoxLooks = {
  id: string;
  title: string;
  /** Two short facts on top of the front, such as the system and the year. */
  facts: [string | null, string | null];
  colors: readonly [string, string, string, string];
  /** Around every side, in the color of its state. */
  rim: string;
  /** Behind the front, in the color of its state. */
  glow?: string;
  /** Whether it is selected. It then has one white glow, whatever its state and the theme. */
  isLit?: boolean;
  /** Fills the front under the facts, as wide as the box. */
  picture: ReactNode;
  /** Fills the back of the box, over the title. */
  spine?: ReactNode;
  /** At the bottom of the front, such as stars. */
  foot?: ReactNode;
};

/** A side is laid over the middle of the box and moved into place by its matrix. */
export const sideStyle = (side: Side, size: BoxSize): ViewStyle => {
  const { width, height } = sideSize(side, size);
  return { position: 'absolute', width, height, left: -width / 2, top: -height / 2 };
};

/** A browser has another name for a matrix with depth in it. */
export const isWeb = Platform.OS === 'web';
const placed = (matrix: Matrix) =>
  ({ transform: [isWeb ? { matrix3d: matrix } : { matrix }] }) as unknown as ViewStyle;

const known = new Map<string, { side: Side; style: ViewStyle }[]>();
/** The sides of a box at rest, worked out once for each size and pose. */
function restingSides(size: BoxSize, pose: Pose) {
  const key = `${size.width} ${pose}`;
  let resting = known.get(key);
  if (!resting) {
    const box = boxMatrix(size, stances[pose]);
    resting = sides.flatMap((side) => {
      const matrix = sideMatrix(box, side, size);
      return isSeen(matrix) ? [{ side, style: { ...sideStyle(side, size), ...placed(matrix) } }] : [];
    });
    known.set(key, resting);
  }
  return resting;
}

/** The letters on boxes can't grow, because the boxes don't. The page of a game has them larger. */
const still = { variant: 'small', maxFontSizeMultiplier: 1, accessible: false } as const;

/** What is on one side. */
export function SideArt({
  side,
  size,
  looks,
  isPlain,
}: {
  side: Side;
  size: BoxSize;
  looks: BoxLooks;
  /** Only its colors, for a side that is almost out of sight. */
  isPlain?: boolean;
}) {
  const { colors, facts, title, rim } = looks;
  const { width, height, depth } = size;
  const back = side === 'top' || isPlain ? colors[1] : side === 'side' ? colors[3] : colors[0];
  const glows = !isPlain && (looks.isLit || (looks.glow && side === 'front'));
  return (
    <View
      style={[
        styles.side,
        { borderColor: looks.isLit ? selectedRim : rim, backgroundColor: back },
        glows && { boxShadow: looks.isLit ? selectedGlow : `0 0 13px 1px ${looks.glow}` },
      ]}>
      {side === 'front' && !isPlain && (
        <>
          <View style={[styles.picture, { top: factsHeight, height: height - factsHeight }]}>{looks.picture}</View>
          <View style={[styles.facts, { backgroundColor: colors[3] }]}>
            {facts.map((fact, at) => (
              <AppText key={at} {...still} numberOfLines={1} style={[styles.fact, { color: colors[2] }]}>
                {fact}
              </AppText>
            ))}
          </View>
          <View style={[styles.hinge, { backgroundColor: colors[2] }]} />
          {looks.foot}
        </>
      )}
      {side === 'spine' && (
        <>
          <View style={[styles.band, { backgroundColor: colors[1] }]} />
          <View style={[styles.band, styles.lower, { backgroundColor: colors[1] }]} />
          <View
            style={[
              styles.name,
              {
                width: height - 28,
                height: depth - 4,
                left: (depth - 4 - (height - 28)) / 2,
                top: (height - 4 - (depth - 4)) / 2,
              },
            ]}>
            <AppText {...still} numberOfLines={depth < 38 ? 1 + Number(depth > 31) : 2} style={[styles.title, { color: colors[2] }]}>
              {title}
            </AppText>
          </View>
          {looks.spine}
        </>
      )}
      {side === 'side' && <View style={[styles.pages, { left: width / 16, right: width / 16 }]} />}
    </View>
  );
}

/** A box at rest, drawn around a point: its middle. */
export const RestingBox = memo(function RestingBox({
  looks,
  size,
  pose,
  covered,
}: {
  looks: BoxLooks;
  size: BoxSize;
  pose: Pose;
  /** Another one lies on it. */
  covered?: boolean;
}) {
  return (
    <>
      {restingSides(size, pose)
        // The top of a lying box is its front, or its back.
        .filter(({ side }) => !covered || side === 'spine')
        .map(({ side, style }) => (
          <View key={side} style={style}>
            <SideArt side={side} size={size} looks={looks} isPlain={pose === 'lying' && side === 'front'} />
          </View>
        ))}
    </>
  );
});

/** Soft, because nothing else glows. Mitch found a brighter one too much, and only a line too little. */
const selectedRim = '#dedede';
const selectedGlow = '0 0 14px 3px rgba(255, 255, 255, 0.55)';

const factsHeight = 18;

const styles = StyleSheet.create({
  side: { flex: 1, borderWidth: 2, overflow: 'hidden' },
  picture: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  facts: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: factsHeight,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 6,
    paddingRight: 4,
    gap: 4,
  },
  fact: { lineHeight: factsHeight, flexShrink: 1 },
  hinge: { position: 'absolute', left: 3, top: 0, bottom: 0, width: 2, opacity: 0.35 },
  band: { position: 'absolute', left: 0, right: 0, top: 0, height: 5 },
  lower: { top: undefined, bottom: 0, height: 9 },
  name: { position: 'absolute', justifyContent: 'center', transform: [{ rotate: '90deg' }] },
  title: { lineHeight: 15 },
  pages: { position: 'absolute', top: 5, bottom: 5, backgroundColor: '#ffffff', opacity: 0.5 },
});
