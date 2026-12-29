/** The list of themes to choose from, and which one is on. */

import { thisDevice } from '@/config/desktop';
import { themes } from './palettes';
import type { Palette } from './theme';

export { themes };

export type ThemeId = keyof typeof themes;

/** `auto` follows the phone's light or dark setting. */
export type ThemeChoice = ThemeId | 'auto';

export const defaultChoice: ThemeChoice = 'auto';
export const themeIds = Object.keys(themes) as ThemeId[];

/** Falls back to the default if the saved theme no longer exists. */
export const toThemeChoice = (saved: string | null): ThemeChoice =>
  themeIds.find((id) => id === saved) ?? defaultChoice;

export function resolveTheme(choice: ThemeChoice, phoneIsDark: boolean): Palette {
  if (choice === 'auto') return phoneIsDark ? themes.midnight : themes.beige;
  return themes[choice];
}

export const choiceName = (choice: ThemeChoice) =>
  choice === 'auto' ? `Match ${thisDevice}` : themes[choice].name;
