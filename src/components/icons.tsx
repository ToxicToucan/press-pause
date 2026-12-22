import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme';

/** Two ribbon bookmarks that read as a pause sign. Matches docs/images/logo.svg. */
export function PauseMark({ size = 32, color = colors.accent }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="24 24 72 72">
      <Path fill={color} d="M35 27h15a4 4 0 0 1 4 4v62L42.5 82 31 93V31a4 4 0 0 1 4-4z" />
      <Path fill={color} d="M70 27h15a4 4 0 0 1 4 4v62L77.5 82 66 93V31a4 4 0 0 1 4-4z" />
    </Svg>
  );
}

const outlines = {
  home: 'M4 11.2 12 4.5l8 6.7V19a1.2 1.2 0 0 1-1.2 1.2H14.500v-5.700h-5v5.700H5.200A1.200 1.200 0 0 1 4 19z',
  library: 'M4.500 4.500h6v15h-6zM13.500 4.500h6v15h-6z',
  more: 'M5 7h14M5 12h14M5 17h9',
  plus: 'M12 5v14M5 12h14',
  back: 'M14.500 5.500 8 12l6.500 6.500',
} as const;

export type IconName = keyof typeof outlines;

export function Icon({ name, size = 24, color = colors.accent }: { name: IconName; size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={outlines[name]} stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
