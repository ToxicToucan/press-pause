import { View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';

import type { Game } from '@/domain/game';
import { borderWidth, edges, useTheme } from '@/theme';

import { coverArt, coverFor } from './cover-art';
import { coverHeight, coverWidth } from './cover-scenes';

/** Stands in for box art. Decorative, so always show the title next to it. */
export function Cover({ game }: { game: Pick<Game, 'id' | 'genre' | 'cover'> }) {
  const theme = useTheme();
  const { covers, colors } = theme;
  const { scene, palette: paletteName, mirrored } = coverFor(game);
  const palette = covers[paletteName];
  const { base, layers } = coverArt(scene);
  return (
    <View
      accessible={false}
      style={{
        width: '100%',
        aspectRatio: coverWidth / coverHeight,
        borderWidth,
        ...edges(theme, 'sunken', colors.line),
        overflow: 'hidden',
      }}>
      <Svg
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid slice"
        viewBox={`0 0 ${coverWidth} ${coverHeight}`}>
        <Rect width={coverWidth} height={coverHeight} fill={palette[base]} />
        <G transform={mirrored ? `translate(${coverWidth} 0) scale(-1 1)` : undefined}>
          {layers.map(({ shade, path }) => (
            <Path key={shade} d={path} fill={palette[shade]} />
          ))}
        </G>
      </Svg>
    </View>
  );
}
