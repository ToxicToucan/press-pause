import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme';

/** Two pixel-edged bookmarks that read as a pause sign. `height` works best in steps of 16. */
export function PauseMark({ height = 22 }: { height?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={(height * 14) / 16} height={height} viewBox="0 0 14 16">
      <Path fill={colors.mark} d="M0 0h6v16h-1v-1h-1v-1h-2v1h-1v1h-1zM8 0h6v16h-1v-1h-1v-1h-2v1h-1v1h-1z" />
    </Svg>
  );
}
