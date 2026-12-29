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
import { boxKinds, type BoxKind, type BoxKindName } from '@/domain/box-kinds';
import type { ConsoleJoke } from '@/domain/console-names';
import type { Pose } from '@/domain/shelf';
import { inkOn } from '@/theme/ink';

import { AppText } from '../app-text';

/** Everything the bookcase knows about what stands in it. */
export type BoxLooks = {
  id: string;
  title: string;
  /** Two short facts on top of the front, such as the system and the year. */
  facts: [string | null, string | null];
  colors: readonly [string, string, string, string];
  /** What it is made of, and whether it is wider than high. */
  kind: BoxKindName;
  /** What it came for, on top of the spine: whole, and for one without the room. */
  tag: readonly [string, string] | null;
  joke: ConsoleJoke | null;
  /** Around every side, in the color of its state. */
  rim: string;
  /** Behind the front, in the color of its state. */
  glow?: string;
  /** Whether it is selected. It then has one white glow, whatever its state and the theme. */
  isLit?: boolean;
  /** Fills the front under the facts. It is upright, and `pictureShape` wide next to its height. */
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
  const key = `${size.width} ${size.height} ${size.depth} ${pose}`;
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
  const { colors, facts, rim } = looks;
  const { width, height } = size;
  const kind: BoxKind = boxKinds[looks.kind];
  const isPlastic = kind.made === 'plastic';
  const back = side === 'top' || isPlain ? colors[1] : side === 'side' ? colors[3] : colors[0];
  const glows = !isPlain && (looks.isLit || (looks.glow && side === 'front'));
  return (
    <View
      style={[
        styles.side,
        { borderColor: looks.isLit ? selectedRim : rim, backgroundColor: back },
        isPlastic && side === 'front' && styles.plastic,
        glows && { boxShadow: looks.isLit ? selectedGlow : `0 0 13px 1px ${looks.glow}` },
      ]}>
      {side === 'front' && !isPlain && (
        <>
          <Front looks={looks} width={width - 4} height={height - 4 - factsHeight} isWide={kind.isWide} />
          <View style={[styles.facts, { backgroundColor: colors[3] }]}>
            {facts.map((fact, at) => (
              <AppText key={at} {...still} numberOfLines={1} style={[styles.fact, { color: colors[2] }]}>
                {fact}
              </AppText>
            ))}
          </View>
          {isPlastic && <View style={[styles.hinge, { backgroundColor: colors[2] }]} />}
          {looks.foot}
        </>
      )}
      {side === 'spine' && <Spine looks={looks} size={size} />}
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

/** Fills the front with an upright cover. On a wide box it stands at the left, with the title beside it, so nothing lies on it. */
function Front({ looks, width, height, isWide }: { looks: BoxLooks; width: number; height: number; isWide?: boolean }) {
  const { colors, picture, title } = looks;
  const across = isWide ? Math.round(height * pictureShape) : Math.max(width, height * pictureShape);
  const over = across / pictureShape - height;
  return (
    <View style={[styles.picture, { top: factsHeight, height, backgroundColor: colors[0] }]}>
      <View
        style={{
          position: 'absolute',
          width: across,
          left: isWide ? 0 : (width - across) / 2,
          // What matters on a cover is rarely at its very bottom.
          top: -Math.max(0, over) * 0.35,
        }}>
        {picture}
      </View>
      {isWide && (
        <View style={[styles.beside, { left: across, borderColor: colors[1] }]}>
          <AppText {...still} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.title, { color: inkOn(colors[0], colors[2], colors[3]) }]}>
            {title}
          </AppText>
        </View>
      )}
    </View>
  );
}

/** How long the console's name is on a spine. */
const tagLength = (words: string) => words.length * tagLetter + 9;
/** A system nobody knows can have a long name, which must not take the spine from the title. */
const shortTag = (words: string) => Math.min(48, tagLength(words));

/** The name of the console on top, and under it the title, which is always the largest. */
function Spine({ looks, size: { height, depth } }: { looks: BoxLooks; size: BoxSize }) {
  const { colors, title, tag } = looks;
  // The console only gets its whole name where that costs the title nothing.
  const isWhole = tag && tagLength(tag[0]) + title.length * titleLetter + 26 <= height;
  const words = tag && tag[isWhole ? 0 : 1];
  const top = words ? (isWhole ? tagLength(words) : shortTag(words)) : 0;
  const long = height - 20 - top;
  const across = depth - 4;
  const laid = (from: number, length: number) => ({
    width: length,
    height: across,
    left: (across - length) / 2,
    top: from + (length - across) / 2,
  });
  return (
    <>
      <View style={[styles.band, { backgroundColor: colors[1] }]} />
      <View style={[styles.band, styles.lower, { backgroundColor: colors[1] }]} />
      {words && (
        <View style={[styles.name, laid(5, top), { alignItems: 'center', backgroundColor: colors[2] }]}>
          <AppText {...still} numberOfLines={1} style={[styles.tag, { color: colors[3] }]}>
            {words}
          </AppText>
        </View>
      )}
      <View style={[styles.name, laid(7 + top, long)]}>
        <AppText {...still} numberOfLines={depth < 32 ? 1 : 2} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.title, { color: colors[2] }]}>
          {title}
        </AppText>
      </View>
      {looks.spine}
    </>
  );
}

/** Whether a title needs two lines beside the short name of its console. */
export const isLongOn = (title: string, tag: BoxLooks['tag']) => (height: number) =>
  title.length * titleLetter > height - 20 - (tag ? shortTag(tag[1]) : 0);

/** How wide a letter is on a spine, about, for titles and for consoles. */
const titleLetter = 8;
const tagLetter = 6;
/** Covers are 56 by 75. */
const pictureShape = 56 / 75;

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
  tag: { fontSize: 12, lineHeight: 14 },
  beside: { position: 'absolute', right: 0, top: 0, bottom: 0, padding: 4, justifyContent: 'center', borderLeftWidth: 2 },
  plastic: { borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  pages: { position: 'absolute', top: 5, bottom: 5, backgroundColor: '#ffffff', opacity: 0.5 },
});
