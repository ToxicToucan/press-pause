/** A picture that can be shared, with its button. */

import { Path, Rect, Text } from 'react-native-svg';

import { appInfo } from '@/config/app-info';
import { useTheme } from '@/theme';

/** How wide every picture to share is drawn, and where what is on it starts and ends. */
export const pictureEdges = { width: 360, left: 34, right: 326 };

/** Where the app's name stands, up from the bottom. Leave the line to it. */
export const signatureUp = 32;

/** A window from an old computer around a picture to share, with the app's name at the bottom. */
export function PictureWindow({ heading, height }: { heading: string; height: number }) {
  const { colors, type } = useTheme();
  const { width, right } = pictureEdges;
  const title = { fontFamily: type.label.fontFamily, fontSize: 16.5 };
  const patch = heading.length * 10.5 + 16;
  return (
    <>
      <Rect width={width} height={height} fill={colors.background} />
      <Rect x={20} y={20} width={328} height={height - 32} fill={colors.shadow} />
      <Rect
        x={17}
        y={17}
        width={326}
        height={height - 34}
        fill={colors.surface}
        stroke={colors.mainLine}
        strokeWidth={2}
      />
      <Rect x={18} y={18} width={324} height={34} fill={colors.header} />
      {[0, 1, 2, 3].map((line) => (
        <Rect key={line} x={24} y={26 + line * 6} width={312} height={2} fill={colors.mainStripe} />
      ))}
      <Rect x={width / 2 - patch / 2} y={18} width={patch} height={34} fill={colors.header} />
      <Rect x={18} y={52} width={324} height={2} fill={colors.mainLine} />
      <Text x={width / 2} y={41} textAnchor="middle" fill={colors.mainTitle} {...title}>
        {heading}
      </Text>
      <Text x={right} y={height - signatureUp} textAnchor="end" fill={colors.textMuted} {...title}>
        {appInfo.name}
      </Text>
      {/* The same two bookmarks as PauseMark. */}
      <Path
        transform={`translate(${right - appInfo.name.length * 10.5 - 22} ${height - signatureUp - 13})`}
        fill={colors.mark}
        d="M0 0h6v16h-1v-1h-1v-1h-2v1h-1v1h-1zM8 0h6v16h-1v-1h-1v-1h-2v1h-1v1h-1z"
      />
    </>
  );
}
