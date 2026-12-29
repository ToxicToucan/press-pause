/** The small mark on the timer that says playing or paused. */

import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme';

/** How far the badge sticks out over the corner of the timer. */
export const badgeOverhang = 9;

// On a 14 by 14 grid, two points to a square.
const disc = 'M4 1h6v1h2v2h1v6h-1v2h-2v1H4v-1H2v-2H1V4h1V2h2z';
const ring =
  'M4 0h6v1H4zM2 1h2v1H2zM10 1h2v1h-2zM1 2h1v2H1zM12 2h1v2h-1zM0 4h1v6H0zM13 4h1v6h-1zM1 10h1v2H1zM12 10h1v2h-1zM2 12h2v1H2zM10 12h2v1h-2zM4 13h6v1H4z';
const pause = 'M3 4h3v6h-1v-1h-1v1h-1zM8 4h3v6h-1v-1h-1v1h-1z';
const play = 'M5 3h1v1h1v1h1v1h2v2h-2v1h-1v1h-1v1h-1z';

/**
 * Pause or play in a small round badge on the corner of the timer. It has the colors the timer doesn't
 * have at that moment, so it stands out both ways.
 */
export function TimerBadge({ paused }: { paused: boolean }) {
  const { colors } = useTheme();
  return (
    <Svg width={28} height={28} viewBox="0 0 14 14">
      <Path fill={paused ? colors.accent : colors.surfaceRaised} d={disc} />
      <Path fill={colors.line} d={ring} />
      <Path fill={paused ? colors.onAccent : colors.onSurfaceRaised} d={paused ? play : pause} />
    </Svg>
  );
}
