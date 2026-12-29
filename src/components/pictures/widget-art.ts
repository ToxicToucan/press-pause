/** The pixel art of a game, for the widget. */

import type { Game } from '@/domain/games/game';

import { coverFor } from './cover-art';
import { paintWide } from './cover-scenes';

/** Cells across and down. The subject sits on the right, clear of the words on a wide widget. */
export const widgetArtSize = { columns: 122, rows: 57 };

const subjectEnds = 56;
const top = 8;

/** The last one, because it is asked for after every save. */
let drawn: { key: string; cells: string } | null = null;

/** The pixel art of a game without its own cover: a shade from 0 to 3 for each cell, row by row. */
export function widgetArt(game: Pick<Game, 'id' | 'genre' | 'cover'>) {
  const { scene, palette, mirrored } = coverFor(game);
  const { columns, rows } = widgetArtSize;
  const key = `${scene}.${mirrored}`;
  if (drawn?.key !== key) {
    const picture = mirrored
      ? paintWide(scene, 0, columns).map((row) => [...row].reverse())
      : paintWide(scene, subjectEnds - columns, subjectEnds);
    const cells = picture
      .slice(top, top + rows)
      .map((row) => row.slice(0, columns).join(''))
      .join('');
    drawn = { key, cells };
  }
  return { cells: drawn.cells, palette };
}
