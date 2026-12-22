import type { Theme } from './theme';

export const desktopLight: Theme = {
  dark: false,
  colors: {
    background: '#cbc3ae',
    surface: '#f3eee1',
    surfaceRaised: '#f3eee1',
    header: '#e0d9c7',
    tabBar: '#e0d9c7',
    line: '#26221c',
    text: '#26221c',
    textMuted: '#4f493d',
    accent: '#b23a24',
    onAccent: '#fff9ec',
    mark: '#b23a24',
    // The accent is too faint as small text on the desktop background.
    link: '#26221c',
    done: '#2f6b43',
    unresolved: '#efb93f',
    danger: '#8c2413',
    selectedTab: '#26221c',
    onSelectedTab: '#f3eee1',
  },
  fonts: {
    title: 'DepartureMono_400Regular',
    regular: 'IBMPlexSans_400Regular',
    bold: 'IBMPlexSans_600SemiBold',
  },
  // Departure Mono is a pixel font, sharpest at multiples of 11 and half steps.
  type: {
    screenTitle: { fontSize: 33, lineHeight: 38 },
    cardTitle: { fontSize: 22, lineHeight: 28 },
    label: { fontSize: 16.5, lineHeight: 22 },
    control: { fontSize: 16.5, lineHeight: 22 },
  },
  radius: 0,
  borderWidth: 2,
  controlBorderWidth: 2,
  panelStyle: 'window',
  covers: {
    door: ['#5a2b1e', '#c9683c', '#f6d27a', '#26221c'],
    light: ['#2f5a5c', '#8fb3a2', '#f6e7b4', '#26221c'],
    peaks: ['#a9543c', '#eab777', '#fbf0d2', '#26221c'],
    trees: ['#5d6b3a', '#c3bd6a', '#fbf0c4', '#26221c'],
  },
};

export const desktopDark: Theme = {
  ...desktopLight,
  dark: true,
  colors: {
    background: '#33302b',
    surface: '#45413a',
    surfaceRaised: '#5d574d',
    header: '#544f46',
    tabBar: '#45413a',
    line: '#12100d',
    text: '#eee6d3',
    textMuted: '#b8ae98',
    accent: '#bd4229',
    onAccent: '#fff9ec',
    mark: '#e0664a',
    link: '#eee6d3',
    done: '#9cc88a',
    unresolved: '#efb93f',
    danger: '#f0a08c',
    selectedTab: '#eee6d3',
    onSelectedTab: '#26221c',
  },
};
