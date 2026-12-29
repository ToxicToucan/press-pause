/** A play state with its icon and color. */

import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { PlayState } from '@/domain/games/game';
import { borderWidth, useTheme } from '@/theme';

/** A play state, or a list a game can be on besides it. */
type Tag = PlayState | 'favorite' | 'upNext';

/** The triangle that means go. Only a button has it, or a tag would look like one. */
export const goIcon = 'M1 1H3v1H5v1H7v1H9v1H10v1H9v1H7v1H5v1H3v1H1z';

/** Drawn on 11 by 11 squares. */
const icons: Record<Tag, string> = {
  playing:
    'M1 2h9v1h1v7h-2v-1h-1v-1h-5v1h-1v1h-2v-7h1zM2 4v1h-1v1h1v1h1v-1h1v-1h-1v-1zM8 4v1h1v-1zM7 6v1h1v-1z',
  onHold: 'M2 1h3v9H2zM6 1h3v9H6z',
  started: 'M4 1h3v1h2v2h1v3H9v2H7v1H4V9H2V7H1V4h1V2h2zM4 3v1H3v3h1v1h2V3z',
  beaten: 'M9 2h2v2h-1v1H9v1H8v1H7v1H6v1H4V8H3V7H2V6H1V4h2v1h1v1h1v0h1V5h1V4h1V3h1z',
  dropped:
    'M1 1h2v1h1v1h1v1h1V3h1V2h1V1h2v2H9v1H8v1H7v1h1v1h1v1h1v2H8V9H7V8H6V7H5v1H4v1H3v1H1V8h1V7h1V6h1V5H3V4H2V3H1z',
  notStarted: 'M4 1h3v1h2v2h1v3H9v2H7v1H4V9H2V7H1V4h1V2h2zM4 3v1H3v3h1v1h3V7h1V4H7V3z',
  favorite: 'M5 0h1v1h1v2h4v1h-1v1H9v3h1v2H8V9H7V8H4v1H3v1H1V8h1V5H1V4H0V3h4V1h1z',
  upNext: 'M1 4h4V1h1v1h1v1h1v1h1v1h1v1H9v1H8v1H7v1H6v1H5V7H1z',
};

/** The tag for a filter of the library or a source of a pick, where there is one. */
function tagFor(filter: string): Tag | null {
  const tag = filter === 'favorites' ? 'favorite' : filter;
  return Object.hasOwn(icons, tag) ? (tag as Tag) : null;
}

export const statusTagSize = 28;

/** A small one for a line in a list to pick from, or nothing. */
export function filterMark(filter: string) {
  const tag = tagFor(filter);
  return tag && <StatusTag state={tag} size={20} />;
}

/** Only the icon. `size` is a multiple of 11, which keeps its edges sharp. */
export const TagIcon = ({ state, color, size }: { state: Tag; color: string; size: number }) => (
  <Svg width={size} height={size} viewBox="0 0 11 11">
    <Path d={icons[state]} fill={color} fillRule="evenodd" />
  </Svg>
);

/** The icon for a play state, Favorite or Up next. Its name is always written nearby, so it stays silent. */
export function StatusTag({ state, size = statusTagSize }: { state: Tag; size?: number }) {
  const { colors, status } = useTheme();
  const { fill, ink } =
    state === 'notStarted' ? { fill: colors.surface, ink: colors.textMuted } : status[state];
  // Whole points per square keep the edges sharp.
  const icon = Math.max(1, Math.floor((size - borderWidth * 2) / 11)) * 11;
  return (
    <View
      accessible={false}
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth,
        borderColor: colors.line,
        backgroundColor: fill,
      }}>
      <TagIcon state={state} color={ink} size={icon} />
    </View>
  );
}
