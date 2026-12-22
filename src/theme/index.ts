import { Platform } from 'react-native';

export const colors = {
  background: '#121016',
  surface: '#1C1924',
  surfaceRaised: '#332C49',
  line: '#35313F',
  text: '#F5EFE6',
  textMuted: '#A9A2AE',
  accent: '#B8AFF5',
  onAccent: '#1B1727',
  done: '#91B9A2',
  unresolved: '#D8B477',
  danger: '#F0A3A0',
} as const;

/** Serif is reserved for the player's own words. Interface text stays sans. */
export const fonts = {
  sans: Platform.select({ ios: 'system-ui', default: undefined }),
  serif: Platform.select({ ios: 'ui-serif', web: 'Georgia, serif', default: 'serif' }),
};

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const radius = { sm: 10, md: 16, lg: 22 } as const;

export const maxContentWidth = 720;
