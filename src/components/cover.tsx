import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { borderWidth, edges, useTheme } from '@/theme';

import { coverArt, coverHeight, coverWidth, sceneFor } from './cover-art';

/** Stands in for box art. Decorative, so always show the title next to it. */
export function Cover({ gameId }: { gameId: string }) {
  const theme = useTheme();
  const { covers, colors } = theme;
  const scene = sceneFor(gameId);
  const palette = covers[scene];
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
        {layers.map(({ shade, path }) => (
          <Path key={shade} d={path} fill={palette[shade]} />
        ))}
      </Svg>
    </View>
  );
}
