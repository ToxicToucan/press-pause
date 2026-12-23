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
