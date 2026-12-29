/** The drawings of the microphone and the arrows. */

import Svg, { Path } from 'react-native-svg';

/** A microphone, or a square to stop it. Sharpest at 20 by 22. */
export const MicIcon = ({ color, on }: { color: string; on?: boolean }) => (
  <Svg width={20} height={22} viewBox="0 0 10 11">
    <Path
      fill={color}
      d={
        on
          ? 'M1 2h8v8h-8z'
          : 'M4 0h2v1h1v5h-1v1h-2v-1h-1v-5h1zM1 4h1v3h1v1h4v-1h1v-3h1v4h-1v1h-2v1h2v1h-6v-1h2v-1h-2v-1h-1z'
      }
    />
  </Svg>
);

/** Puts the keyboard away. Sharpest at 20 by 16. */
export const DownIcon = ({ color }: { color: string }) => (
  <Svg width={20} height={16} viewBox="0 0 10 8">
    <Path
      fill={color}
      d="M1 1h1v2h-1zM2 2h1v2h-1zM3 3h1v2h-1zM4 4h2v2h-2zM6 3h1v2h-1zM7 2h1v2h-1zM8 1h1v2h-1z"
    />
  </Svg>
);

/** Slides a box back into its page. Flatter and wider, so it isn't taken for the other one. */
export const ShrinkIcon = ({ color }: { color: string }) => (
  <Svg width={28} height={8} viewBox="0 0 14 4">
    <Path fill={color} d="M0 0h3v1h-3zM1 1h4v1h-4zM3 2h8v1h-8zM5 3h4v1h-4zM9 1h4v1h-4zM11 0h3v1h-3z" />
  </Svg>
);
