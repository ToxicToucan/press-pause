/** The pause sign made of two bookmarks, and the play sign. */

import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme';

/** Two pixel-edged bookmarks that read as a pause sign. `height` works best in steps of 16. */
export function PauseMark({ height = 22, color }: { height?: number; color?: string }) {
  const { colors } = useTheme();
  return (
    <Svg width={(height * 14) / 16} height={height} viewBox="0 0 14 16">
      <Path
        fill={color ?? colors.mark}
        d="M0 0h6v16h-1v-1h-1v-1h-2v1h-1v1h-1zM8 0h6v16h-1v-1h-1v-1h-2v1h-1v1h-1z"
      />
    </Svg>
  );
}

/** The other half of the pair, for starting the timer. It takes the same space as the pause sign. */
export function StartMark({ height, color }: { height: number; color: string }) {
  return (
    <Svg width={(height * 14) / 16} height={height} viewBox="0 0 14 16">
      <Path fill={color} d="M1 0h2v1h1v1h2v1h1v1h2v1h1v1h2v1h1v2h-1v1h-2v1h-1v1h-2v1h-1v1h-2v1h-1v1H1z" />
    </Svg>
  );
}
