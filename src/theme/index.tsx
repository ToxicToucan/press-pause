import { createContext, use, useMemo } from 'react';
import { useColorScheme } from 'react-native';

import type { Theme } from './theme';
import { defaultChoice, resolveTheme } from './themes';

export { edges } from './edges';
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

/** Error screens can appear before the saved theme is known, so they match the phone. */
export function useTheme(): Theme {
  const phoneIsDark = useColorScheme() === 'dark';
  return use(ThemeContext) ?? resolveTheme(defaultChoice, phoneIsDark);
}

/** Builds styles from the current theme. Define `make` outside the component. */
export function useStyles<T>(make: (theme: Theme) => T): T {
  const theme = useTheme();
  return useMemo(() => make(theme), [make, theme]);
}
