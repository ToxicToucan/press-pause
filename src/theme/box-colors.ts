import { contrast, coverShades, toCoverColors } from './cover-colors';
import { inkOn } from './ink';
import type { Palette, Theme } from './theme';

/** The four colors of a box: its paper, a bright one, a light one and a dark one. */
export type BoxColors = Palette['covers'][keyof Palette['covers']];

/** From the player's own cover once its colors are known, or else those of the drawing on it. */
export const boxColors = (own: string | null, drawn: BoxColors, dark: boolean): BoxColors => {
  const read = toCoverColors(own);
  return read ? coverShades(read, dark) : drawn;
};

const translucent = '#00000077';

/**
 * The theme in the colors of a box, for everything on its back: buttons, text boxes and menus. The colors
 * of play states, Favorite and Up next stay as they are, because they are read by color.
 */
export function boxTheme(theme: Theme, [paper, bright, light, dark]: BoxColors): Theme {
  const print = inkOn(dark, light);
  // The large button has to stand out from the paper it is on.
  const accent = contrast(bright, paper) >= 1.6 ? bright : light;
  const onAccent = inkOn(accent, dark, light);
  const line = [bright, light].find((color) => contrast(color, dark) >= 2) ?? print;
  const ink = inkOn(paper, light, dark);
  // Words in a text box have the color of the words beside it.
  const box = contrast(print, paper) >= 4.5 ? paper : dark;
  return {
    ...theme,
    dark: contrast(dark, '#ffffff') > contrast(dark, '#000000'),
    bevel: null,
    keys: { edge: line, shadow: translucent },
    colors: {
      ...theme.colors,
      background: paper,
      surface: dark,
      header: dark,
      tabBar: dark,
      surfaceRaised: dark,
      line,
      panelLine: line,
      shadow: translucent,
      mainLine: line,
      mainStripe: line,
      mainTitle: print,
      text: print,
      textMuted: print,
      onBackground: ink,
      onBackgroundMuted: ink,
      onHeader: print,
      onTabBar: print,
      onSurfaceRaised: print,
      accent,
      onAccent,
      mark: accent,
      done: print,
      selected: accent,
      onSelected: onAccent,
      box,
      boxLine: line,
      link: ink,
      danger: inkOn(dark, theme.colors.danger, print),
    },
  };
}

/** The color of a state around a box. Mitch wanted it calmer, so that a selected one stands out: 70% of it, on the color of the lines. */
export function softened(state: string, line: string): string {
  const at = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return '#' + [1, 3, 5].map((i) => Math.round(at(state, i) * 0.7 + at(line, i) * 0.3).toString(16).padStart(2, '0')).join('');
}
