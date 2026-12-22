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

/** The other half of the pair, for starting the timer. */
export function StartMark({ height, color }: { height: number; color: string }) {
  return (
    <Svg width={(height * 10) / 16} height={height} viewBox="0 0 10 16">
      <Path fill={color} d="M0 0h2v1h2v2h2v2h2v2h2v2h-2v2h-2v2h-2v2h-2v1h-2z" />
    </Svg>
  );
}
