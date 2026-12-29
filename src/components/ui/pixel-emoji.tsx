/** Draws an emoji as pixels, in one color of the theme. */

import { PixelRatio } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import drawings from '@/assets/pixel-emoji/emoji.json';
import { emojiCode } from '@/domain/games/own-tab';

const dots = 16;
const rows: Record<string, string> = drawings;

export const isDrawn = (code: string) => code in rows;

const paths = new Map<string, string>();

/** Each row is 16 dots as four hexadecimal digits. Dots side by side become one bar. */
function pathOf(code: string): string {
  const known = paths.get(code);
  if (known !== undefined) return known;
  let path = '';
  for (let y = 0; y < dots; y++) {
    const row = parseInt(rows[code]?.slice(y * 4, y * 4 + 4) ?? '0', 16);
    const isOn = (x: number) => ((row >> (dots - 1 - x)) & 1) === 1;
    for (let x = 0; x < dots; x++) {
      if (!isOn(x)) continue;
      const from = x;
      while (x + 1 < dots && isOn(x + 1)) x++;
      const width = x + 1 - from;
      path += `M${from} ${y}h${width}v1h-${width}z`;
    }
  }
  paths.set(code, path);
  return path;
}

/** An emoji as pixels in one color, since the phone's own emoji can't take the theme's. */
export function PixelEmoji({ emoji, color, size = 22 }: { emoji: string; color: string; size?: number }) {
  // Whole pixels per dot keep the edges sharp.
  const ratio = PixelRatio.get();
  const side = (Math.max(1, Math.round((size / dots) * ratio)) / ratio) * dots;
  return (
    <Svg width={side} height={side} viewBox={`0 0 ${dots} ${dots}`}>
      <Path fill={color} d={pathOf(emojiCode(emoji))} />
    </Svg>
  );
}
