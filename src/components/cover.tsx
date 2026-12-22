import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { useTheme } from '@/theme';

import { coverArt, coverHeight, coverWidth, sceneFor } from './cover-art';

/** Stands in for box art. Decorative, so always show the title next to it. */
export function Cover({ gameId }: { gameId: string }) {
  const { covers, colors, radius, controlBorderWidth } = useTheme();
  const scene = sceneFor(gameId);
  const palette = covers[scene];
  const { base, layers } = coverArt(scene);
  return (
    <View
      accessible={false}
      style={{
        width: '100%',
        aspectRatio: coverWidth / coverHeight,
        borderRadius: radius,
        borderWidth: controlBorderWidth,
        borderColor: colors.line,
        overflow: 'hidden',
      }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${coverWidth} ${coverHeight}`}>
        <Rect width={coverWidth} height={coverHeight} fill={palette[base]} />
        {layers.map(({ shade, path }) => (
          <Path key={shade} d={path} fill={palette[shade]} />
        ))}
      </Svg>
    </View>
  );
}
