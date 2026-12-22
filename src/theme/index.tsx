import { createContext, use, useMemo } from 'react';

import { defaultLook, looks } from './looks';
import type { Theme } from './theme';

export { defaultLook, lookIds, looks, toLookId, type LookId } from './looks';
export { space, type Theme } from './theme';

export const ThemeContext = createContext<Theme>(looks[defaultLook].theme);

export const useTheme = () => use(ThemeContext);

/** Builds styles from the current theme. Define `make` outside the component. */
export function useStyles<T>(make: (theme: Theme) => T): T {
  const theme = useTheme();
  return useMemo(() => make(theme), [make, theme]);
}
