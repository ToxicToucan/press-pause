import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { Game } from '@/domain/game';
import { fonts, radius, space } from '@/theme';

import { AppText } from './app-text';
import { coverStyle, type CoverScene } from './cover-style';

/** Drawn on a 100 by 133 canvas. `far` sits behind `near`. */
const scenery: Record<CoverScene, { far: string; near: string }> = {
  hills: {
    far: 'M0 84 22 62l16 15 24-29 38 40v45H0z',
    near: 'M0 106c18-14 34-12 50-3s34 8 50-6v36H0z',
  },
  door: {
    far: 'M0 74h100v59H0z',
    near: 'M0 133V96h28V72a22 22 0 0 1 44 0v24h28v37H64V74a14 14 0 0 0-28 0v59z',
  },
  tower: {
    far: 'M0 98 30 78l24 14 46-22v63H0z',
    near: 'M0 133v-28h38V60h-4V50h6v5h7v-5h6v5h7v-5h6v10h-4v45h38v28z',
  },
  sea: {
    far: 'M0 82h100v51H0z',
    near: 'M0 100q12.500-7 25 0t25 0 25 0 25 0v33H0z',
  },
};

type Props = { game: Pick<Game, 'id' | 'title'>; size?: 'card' | 'large'; square?: boolean };

/** Stands in for box art, so a game never looks unfinished without a picture. */
export function Cover({ game, size = 'card', square }: Props) {
  const { palette, scene, moonX } = coverStyle(game.id);
  // Unique per drawing, because the same cover can be on two screens at once.
  const gradientId = `sky${useId().replace(/\W/g, '')}`;
  const large = size === 'large';
  return (
    <View style={[styles.cover, square && styles.square]}>
      <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 133" preserveAspectRatio="xMidYMax slice">
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={palette.near} />
            <Stop offset="1" stopColor={palette.sky} />
          </LinearGradient>
        </Defs>
        <Rect width="100" height="133" fill={`url(#${gradientId})`} />
        {/* Sits low so a three-line title has clear sky behind it. */}
        <G transform="translate(0 16)">
          <Circle cx={moonX} cy="58" r="15" fill={palette.glow} opacity={0.14} />
          <Circle cx={moonX} cy="58" r="9" fill={palette.glow} opacity={0.85} />
          <Path d={scenery[scene].far} fill={palette.far} />
          <Path d={scenery[scene].near} fill={palette.near} />
        </G>
      </Svg>
      <AppText
        numberOfLines={3}
        maxFontSizeMultiplier={1.3}
        style={[styles.title, large && styles.titleLarge]}>
        {game.title}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { width: '100%', aspectRatio: 3 / 4, borderRadius: radius.md, overflow: 'hidden' },
  square: { aspectRatio: 1 },
  title: { margin: space.md, fontFamily: fonts.serif, fontSize: 19, lineHeight: 23 },
  titleLarge: { margin: space.lg, fontSize: 30, lineHeight: 35 },
});
