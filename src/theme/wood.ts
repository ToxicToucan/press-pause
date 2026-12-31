/** The wood of the bookcase. */

import type { PlayState } from '@/domain/games/game';

import type { Theme } from './theme';

/** The bookcase on Home, in the colors of the theme. */
export type Wood = {
  /** Behind the boxes. */
  wall: string;
  /** The board they stand on, from the back to its front edge. */
  top: string;
  light: string;
  front: string;
  grain: string;
  edge: string;
  /** Signs and dividers. */
  paper: string;
  ink: string;
};

const parts = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
/** A color on the way from one to another: 0 is the first, 1 is the second. */
const mix = (from: string, to: string, much: number) => {
  const [a, b] = [parts(from), parts(to)];
  return `#${a
    .map((part, at) =>
      Math.round(part + (b[at] - part) * much)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
};

/** The wall behind a shelf, lightly in the color of what is on it. */
export function wallOf(theme: Theme, wall: string, shelf?: PlayState | 'upNext' | 'favorite'): string {
  if (!shelf || shelf === 'notStarted' || theme.plainShelves) return wall;
  return mix(wall, theme.status[shelf].fill, theme.dark ? 0.14 : 0.17);
}

/** Real wood in light themes. In dark ones the boards are painted, or they would be all one sees. */
export function woodOf({ dark, colors }: Pick<Theme, 'dark' | 'colors'>): Wood {
  if (!dark) {
    return {
      wall: mix(colors.background, '#000000', 0.09),
      top: '#c8965a',
      light: '#e0b67c',
      front: '#a8713d',
      grain: '#8a5a2e',
      edge: '#26221c',
      paper: '#fff6dc',
      ink: '#26221c',
    };
  }
  const paint = (much: number) => mix(colors.background, colors.accent, much);
  return {
    wall: mix(colors.background, '#000000', 0.32),
    top: paint(0.44),
    light: paint(0.66),
    front: paint(0.3),
    grain: paint(0.17),
    edge: mix(colors.background, '#000000', 0.7),
    paper: '#e4dcc8',
    ink: '#26221c',
  };
}
