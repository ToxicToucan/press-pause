/** The drawings on tabs, as rows of dots. */

import type { TabId } from '@/domain/games/tabs';

/** `manage` is a plus: the button that turns tabs on and off, and everything that adds something. */
export type TabIcon =
  | TabId
  | 'manage'
  | 'done'
  | 'home'
  | 'player'
  | 'pad'
  | 'options'
  | 'search'
  | 'back'
  | 'forward'
  | 'up'
  | 'down'
  | 'guide'
  | 'controls'
  | 'pin'
  | 'misc'
  | 'app'
  | 'folder'
  | 'newFolder'
  | 'play'
  | 'pause'
  | 'stop'
  | 'rewind'
  | 'skip'
  | 'speaker'
  | 'list'
  | 'covers'
  | 'box'
  | 'undo'
  | 'redo'
  | 'draw'
  | 'turn'
  | 'bin'
  | 'close'
  | 'select'
  | 'star'
  | 'starred'
  | 'dots';

/** Paths on an 11 by 10 grid, sharpest at 22 by 20. */
export const tabIcons: Record<TabIcon, string> = {
  journal:
    'M1 0h9v1h-9zM0 1h2v1h-2zM10 1h1v1h-1zM0 2h2v1h-2zM3 2h5v1h-5zM10 2h1v1h-1zM0 3h2v1h-2zM10 3h1v1h-1zM0 4h2v1h-2zM3 4h5v1h-5zM10 4h1v1h-1zM0 5h2v1h-2zM10 5h1v1h-1zM0 6h2v1h-2zM3 6h3v1h-3zM10 6h1v1h-1zM0 7h2v1h-2zM10 7h1v1h-1zM0 8h2v1h-2zM10 8h1v1h-1zM1 9h9v1h-9z',
  notes:
    'M1 0h6v1h-6zM1 1h1v1h-1zM6 1h2v1h-2zM1 2h1v1h-1zM6 2h3v1h-3zM1 3h1v1h-1zM8 3h1v1h-1zM1 4h1v1h-1zM3 4h4v1h-4zM8 4h1v1h-1zM1 5h1v1h-1zM8 5h1v1h-1zM1 6h1v1h-1zM3 6h4v1h-4zM8 6h1v1h-1zM1 7h1v1h-1zM8 7h1v1h-1zM1 8h1v1h-1zM3 8h2v1h-2zM8 8h1v1h-1zM1 9h8v1h-8z',
  misc: 'M1 1h4v1h-4zM6 1h4v1h-4zM1 2h4v1h-4zM6 2h4v1h-4zM1 3h4v1h-4zM6 3h4v1h-4zM1 4h4v1h-4zM6 4h4v1h-4zM1 6h4v1h-4zM6 6h4v1h-4zM1 7h4v1h-4zM6 7h4v1h-4zM1 8h4v1h-4zM6 8h4v1h-4zM1 9h4v1h-4zM6 9h4v1h-4z',
  mystery:
    'M2 0h7v1h-7zM1 1h3v1h-3zM7 1h3v1h-3zM1 2h2v1h-2zM8 2h2v1h-2zM7 3h3v1h-3zM5 4h4v1h-4zM4 5h3v1h-3zM4 6h2v1h-2zM4 8h2v1h-2zM4 9h2v1h-2z',
  item: 'M3 0h5v1h-5zM2 1h1v1h-1zM8 1h1v1h-1zM1 2h9v1h-9zM0 3h11v1h-11zM0 4h2v1h-2zM9 4h2v1h-2zM0 5h2v1h-2zM3 5h5v1h-5zM9 5h2v1h-2zM0 6h2v1h-2zM3 6h5v1h-5zM9 6h2v1h-2zM0 7h2v1h-2zM9 7h2v1h-2zM0 8h11v1h-11zM1 9h9v1h-9z',
  place:
    'M3 0h5v1h-5zM2 1h7v1h-7zM1 2h3v1h-3zM7 2h3v1h-3zM1 3h2v1h-2zM8 3h2v1h-2zM1 4h2v1h-2zM8 4h2v1h-2zM1 5h3v1h-3zM7 5h3v1h-3zM2 6h7v1h-7zM3 7h5v1h-5zM4 8h3v1h-3zM5 9h1v1h-1z',
  person:
    'M3 0h5v1h-5zM2 1h7v1h-7zM2 2h7v1h-7zM2 3h7v1h-7zM3 4h5v1h-5zM1 6h9v1h-9zM0 7h11v1h-11zM0 8h11v1h-11zM0 9h11v1h-11z',
  puzzle:
    'M3 0h3v1h-3zM3 1h3v1h-3zM1 2h8v1h-8zM1 3h8v1h-8zM1 4h9v1h-9zM1 5h10v1h-10zM1 6h9v1h-9zM1 7h8v1h-8zM1 8h2v1h-2zM5 8h4v1h-4zM1 9h2v1h-2zM5 9h4v1h-4z',
  code: 'M3 0h2v1h-2zM7 0h2v1h-2zM3 1h2v1h-2zM7 1h2v1h-2zM1 2h10v1h-10zM1 3h10v1h-10zM2 4h2v1h-2zM6 4h2v1h-2zM2 5h2v1h-2zM6 5h2v1h-2zM0 6h10v1h-10zM0 7h10v1h-10zM1 8h2v1h-2zM5 8h2v1h-2zM1 9h2v1h-2zM5 9h2v1h-2z',
  power:
    'M6 0h3v1h-3zM5 1h3v1h-3zM4 2h3v1h-3zM3 3h3v1h-3zM2 4h7v1h-7zM1 5h7v1h-7zM4 6h3v1h-3zM3 7h3v1h-3zM2 8h3v1h-3zM2 9h1v1h-1z',
  achievement:
    'M2 0h7v1h-7zM0 1h11v1h-11zM0 2h1v1h-1zM2 2h7v1h-7zM10 2h1v1h-1zM0 3h1v1h-1zM2 3h7v1h-7zM10 3h1v1h-1zM1 4h9v1h-9zM3 5h5v1h-5zM4 6h3v1h-3zM5 7h1v1h-1zM4 8h3v1h-3zM2 9h7v1h-7z',
  script:
    'M0 0h2v1h-2zM4 0h2v1h-2zM8 0h2v1h-2zM1 1h2v1h-2zM5 1h2v1h-2zM9 1h2v1h-2zM0 2h11v1h-11zM0 3h1v1h-1zM10 3h1v1h-1zM0 4h1v1h-1zM2 4h6v1h-6zM10 4h1v1h-1zM0 5h1v1h-1zM10 5h1v1h-1zM0 6h1v1h-1zM2 6h6v1h-6zM10 6h1v1h-1zM0 7h1v1h-1zM10 7h1v1h-1zM0 8h1v1h-1zM10 8h1v1h-1zM0 9h11v1h-11z',
  back: 'M0 4h1v2h-1zM1 3h1v4h-1zM2 2h1v6h-1zM3 1h1v8h-1zM4 4h7v2h-7z',
  forward: 'M10 4h1v2h-1zM9 3h1v4h-1zM8 2h1v6h-1zM7 1h1v8h-1zM0 4h7v2h-7z',
  up: 'M5 0h1v1h-1zM4 1h3v1h-3zM3 2h5v1h-5zM2 3h7v1h-7zM1 4h9v1h-9zM4 5h3v5h-3z',
  down: 'M4 0h3v5h-3zM1 5h9v1h-9zM2 6h7v1h-7zM3 7h5v1h-5zM4 8h3v1h-3zM5 9h1v1h-1z',
  guide: 'M0 1h4v1h1v7h-1v-1h-4zM7 1h4v7h-4v1h-1v-7h1z',
  controls:
    'M2 2h7v1h1v1h1v4h-1v1h-2v-1h-1v-1h-3v1h-1v1h-2v-1h-1v-4h1v-1h1zM3 4v1h-1v1h1v1h1v-1h1v-1h-1v-1zM7 5v1h2v-1z',
  manage:
    'M4 1h3v1h-3zM4 2h3v1h-3zM4 3h3v1h-3zM1 4h9v1h-9zM1 5h9v1h-9zM1 6h9v1h-9zM4 7h3v1h-3zM4 8h3v1h-3zM4 9h3v1h-3z',
  bin: 'M4 0h3v1h3v1H1V1h3zM2 3h7v7H2zM3 4v5h1V4zM5 4v5h1V4zM7 4v5h1V4z',
  turn: 'M3 1h5v1h1v1h1v2h1v1h-1v1H9V6H8V5h1V4H8V3H3v1H2v3h1v1h4v1h1v1H3V9H2V8H1V3h1V2h1z',
  select:
    'M0 0h11v1h-11zM0 1h1v1h-1zM10 1h1v1h-1zM0 2h1v1h-1zM8 2h1v1h-1zM10 2h1v1h-1zM0 3h1v1h-1zM7 3h2v1h-2zM10 3h1v1h-1zM0 4h1v1h-1zM2 4h1v1h-1zM6 4h2v1h-2zM10 4h1v1h-1zM0 5h1v1h-1zM2 5h2v1h-2zM5 5h2v1h-2zM10 5h1v1h-1zM0 6h1v1h-1zM3 6h3v1h-3zM10 6h1v1h-1zM0 7h1v1h-1zM4 7h1v1h-1zM10 7h1v1h-1zM0 8h1v1h-1zM10 8h1v1h-1zM0 9h11v1h-11z',
  done: 'M9 1h2v1h-2zM8 2h2v1h-2zM7 3h2v1h-2zM0 4h2v1h-2zM6 4h2v1h-2zM1 5h2v1h-2zM5 5h2v1h-2zM2 6h4v1h-4zM3 7h2v1h-2z',
  player:
    'M2 0h7v1h-7zM1 1h9v1h-9zM1 2h2v1h-2zM4 2h3v1h-3zM8 2h2v1h-2zM1 3h2v1h-2zM4 3h3v1h-3zM8 3h2v1h-2zM1 4h9v1h-9zM2 5h7v1h-7zM1 7h9v1h-9zM3 8h5v1h-5zM3 9h2v1h-2zM6 9h2v1h-2z',
  home: 'M5 0h1v1h-1zM4 1h3v1h-3zM3 2h5v1h-5zM2 3h7v1h-7zM1 4h9v1h-9zM0 5h11v1h-11zM1 6h9v1h-9zM1 7h3v1h-3zM7 7h3v1h-3zM1 8h3v1h-3zM7 8h3v1h-3zM1 9h3v1h-3zM7 9h3v1h-3z',
  pin: 'M3 0h5v1h-5zM4 1h3v1h-3zM4 2h3v1h-3zM4 3h3v1h-3zM3 4h5v1h-5zM2 5h7v1h-7zM5 6h1v1h-1zM5 7h1v1h-1zM5 8h1v1h-1zM5 9h1v1h-1z',
  search:
    'M2 0h5v1h-5zM1 1h2v1h-2zM6 1h2v1h-2zM1 2h1v1h-1zM7 2h1v1h-1zM1 3h1v1h-1zM7 3h1v1h-1zM1 4h1v1h-1zM7 4h1v1h-1zM1 5h2v1h-2zM6 5h2v1h-2zM2 6h6v1h-6zM7 7h2v1h-2zM8 8h2v1h-2zM9 9h2v1h-2z',
  pad: 'M1 0h1v1h-1zM3 0h1v1h-1zM5 0h1v1h-1zM7 0h1v1h-1zM9 0h1v1h-1zM0 1h11v1h-11zM0 2h1v1h-1zM10 2h1v1h-1zM0 3h1v1h-1zM2 3h7v1h-7zM10 3h1v1h-1zM0 4h1v1h-1zM10 4h1v1h-1zM0 5h1v1h-1zM2 5h7v1h-7zM10 5h1v1h-1zM0 6h1v1h-1zM10 6h1v1h-1zM0 7h1v1h-1zM2 7h4v1h-4zM10 7h1v1h-1zM0 8h1v1h-1zM10 8h1v1h-1zM0 9h11v1h-11z',
  options:
    'M6 1h3v1h-3zM0 2h11v1h-11zM6 3h3v1h-3zM2 4h3v1h-3zM0 5h11v1h-11zM2 6h3v1h-3zM6 7h3v1h-3zM0 8h11v1h-11zM6 9h3v1h-3z',
  app: 'M0 0h11v1h-11zM0 1h1v8h-1zM10 1h1v8h-1zM0 9h11v1h-11zM1 2h9v1h-9zM2 4h3v4h-3zM6 4h3v1h-3zM6 6h3v1h-3z',
  folder: 'M0 1h5v1h-5zM0 2h1v1h-1zM5 2h6v1h-6zM0 3h1v5h-1zM10 3h1v5h-1zM0 8h11v1h-11zM1 4h9v1h-9z',
  newFolder:
    'M0 1h5v1h-5zM0 2h1v1h-1zM5 2h6v1h-6zM0 3h1v5h-1zM10 3h1v5h-1zM0 8h11v1h-11zM5 4h1v3h-1zM4 5h3v1h-3z',
  play: 'M3 0h1v9h-1zM4 1h1v7h-1zM5 2h1v5h-1zM6 3h1v3h-1zM7 4h1v1h-1z',
  pause: 'M2 1h2v8h-2zM7 1h2v8h-2z',
  stop: 'M2 1h7v7h-7z',
  rewind: 'M1 4h1v1h-1zM2 3h1v3h-1zM3 2h1v5h-1zM4 1h1v7h-1zM6 4h1v1h-1zM7 3h1v3h-1zM8 2h1v5h-1zM9 1h1v7h-1z',
  skip: 'M1 1h1v7h-1zM2 2h1v5h-1zM3 3h1v3h-1zM4 4h1v1h-1zM6 1h1v7h-1zM7 2h1v5h-1zM8 3h1v3h-1zM9 4h1v1h-1z',
  speaker:
    'M0 3h2v4h-2zM2 2h1v6h-1zM3 1h1v8h-1zM4 0h1v10h-1zM6 3h1v1h-1zM7 4h1v2h-1zM6 6h1v1h-1zM8 1h1v1h-1zM9 2h1v1h-1zM10 3h1v4h-1zM9 7h1v1h-1zM8 8h1v1h-1z',
  list: 'M0 1h2v2h-2zM4 1h7v1h-7zM0 5h2v2h-2zM4 5h7v1h-7zM4 9h5v1h-5z',
  covers: 'M1 0h4v4h-4zM6 0h4v4h-4zM1 5h4v4h-4zM6 5h4v4h-4z',
  box: 'M1 0h9v1h-9zM1 9h9v1h-9zM1 1h1v8h-1zM9 1h1v8h-1zM7 3h1v2h-1zM6 4h1v2h-1zM5 5h1v2h-1zM4 5h1v2h-1zM3 4h1v2h-1z',
  undo: 'M3 1h1v5h-1zM2 2h1v3h-1zM1 3h1v1h-1zM4 3h4v1h-4zM8 4h1v1h-1zM9 5h1v2h-1zM8 7h1v1h-1zM4 8h4v1h-4z',
  redo: 'M7 1h1v1h-1zM7 2h2v1h-2zM3 3h7v1h-7zM2 4h1v1h-1zM7 4h2v1h-2zM1 5h1v1h-1zM7 5h1v1h-1zM1 6h1v1h-1zM2 7h1v1h-1zM3 8h4v1h-4z',
  draw: 'M7 0h3v1h-3zM6 1h2v1h-2zM9 1h2v1h-2zM5 2h2v1h-2zM10 2h1v1h-1zM4 3h2v1h-2zM7 3h1v1h-1zM9 3h1v1h-1zM3 4h2v1h-2zM8 4h1v1h-1zM2 5h2v1h-2zM7 5h1v1h-1zM1 6h2v1h-2zM6 6h1v1h-1zM0 7h2v1h-2zM3 7h1v1h-1zM5 7h1v1h-1zM0 8h1v1h-1zM2 8h3v1h-3zM0 9h3v1h-3z',
  close:
    'M1 2h1V1h1v1h1v1h1v1h1V3h1V2h1V1h1v1h1v1H9v1H8v1H7v1h1v1h1v1h1v1H9v1H8V9H7V8H6V7H5v1H4v1H3v1H2V9H1V8h1V7h1V6h1V5H3V4H2V3H1z',
  star: 'M5 0h1v2h-1zM4 2h1v1h-1zM6 2h1v1h-1zM0 3h4v1h-4zM7 3h4v1h-4zM1 4h1v1h-1zM9 4h1v1h-1zM2 5h1v2h-1zM8 5h1v2h-1zM5 6h1v1h-1zM1 7h1v2h-1zM4 7h1v1h-1zM6 7h1v1h-1zM9 7h1v2h-1zM2 8h2v1h-2zM7 8h2v1h-2z',
  starred:
    'M5 0h1v2h-1zM4 2h3v1h-3zM0 3h11v1h-11zM1 4h9v1h-9zM2 5h7v2h-7zM1 7h4v1h-4zM6 7h4v1h-4zM1 8h3v1h-3zM7 8h3v1h-3z',
  // Half steps are whole points at 22 by 20.
  dots: 'M1 4h2v2h-2zM4.5 4h2v2h-2zM8 4h2v2h-2z',
};
