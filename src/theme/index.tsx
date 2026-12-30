/**
 * The door to this folder. `useTheme()` gives a component the colors, fonts and sizes, and
 * `useStyles` makes styles from them.
 */

import { createContext, use } from 'react';
import { useColorScheme } from 'react-native';

import { pixelText } from './style';
import type { Theme } from './theme';
import { defaultChoice, resolveTheme } from './themes';

export { edges, keyDown, keyUp } from './edges';
export * from './style';
export {
  choiceName,
  defaultChoice,
  resolveTheme,
  themeIds,
  themes,
  toThemeChoice,
  type ThemeChoice,
} from './themes';
export type { Theme } from './theme';

export const ThemeContext = createContext<Theme | null>(null);

const unsaved: Record<'light' | 'dark', Theme> = {
  light: { ...resolveTheme(defaultChoice, false), ...pixelText },
  dark: { ...resolveTheme(defaultChoice, true), ...pixelText },
};

/** Error screens can appear before the saved theme is known, so they match the phone. */
export function useTheme(): Theme {
  const phoneIsDark = useColorScheme() === 'dark';
  return use(ThemeContext) ?? (phoneIsDark ? unsaved.dark : unsaved.light);
}

/** Styles that were built already. A list has hundreds of the same button, and each would build its own. */
const made = new WeakMap<Theme, Map<unknown, unknown>>();

/** Builds styles from the current theme, once for all that use them. Define `make` outside the component. */
export function useStyles<T>(make: (theme: Theme) => T): T {
  const theme = useTheme();
  let ofTheme = made.get(theme);
  if (!ofTheme) made.set(theme, (ofTheme = new Map()));
  if (!ofTheme.has(make)) ofTheme.set(make, make(theme));
  return ofTheme.get(make) as T;
}
