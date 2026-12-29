/** How many covers fit on a shelf, and how large they are. */

import { space, type TextStyles } from './style';

/** Leaves room for the glow around each cover. */
const coverGap = 20;
export const rowGap = space.lg;

/** Covers and titles get hard to make out below this. */
const minCover = 88;
/** Room for a full caption under the cover. */
const minFullCover = 130;
const heightPerWidth = 75 / 56;

type Shelf = {
  columns: number;
  coverWidth: number;
  /** One small title line, to leave the height to the covers. */
  compact: boolean;
  titleLines: number;
};

/** Space between covers. Grows a little when that lines the last one up with the page edge. */
export function gapFor({ columns, coverWidth }: Shelf, width: number): number {
  const spare = (width - coverWidth * columns) / (columns - 1);
  return spare <= coverGap * 4 ? Math.max(coverGap, Math.floor(spare)) : coverGap;
}

/**
 * Finds the largest covers that put every game on one page. When there are too
 * many for that, covers stop at a readable size, whole rows fill the page and
 * the rest scroll.
 */
export function shelfFor(room: {
  width: number;
  height: number;
  /** Columns to start from, so that a few games don't get enormous covers. */
  columns: number;
  titles: string[];
  fontScale: number;
  text: Pick<TextStyles, 'type' | 'caption' | 'letterWidth'>;
}): Shelf {
  const { width, height, titles, fontScale, text } = room;
  const { type, caption: title, letterWidth } = text;
  const longest = Math.max(1, ...titles.map((title) => title.length));
  const cellWidth = (columns: number) => (width - coverGap * (columns - 1)) / columns;
  const captionHeight = (compact: boolean, lines: number) =>
    space.sm + fontScale * (title.lineHeight * (compact ? 1 : lines) + type.small.lineHeight);
  const coverFor = (columns: number, rows: number, caption: number) =>
    Math.floor(Math.min(cellWidth(columns), ((height + rowGap) / rows - rowGap - caption) / heightPerWidth));

  const most = Math.max(room.columns, Math.floor((width + coverGap) / (minCover + coverGap)));
  /** Tries every number of columns and keeps the one with the largest covers. */
  const best = (compact: boolean): Shelf => {
    let shelf: Shelf = { columns: room.columns, coverWidth: 0, compact, titleLines: 1 };
    for (let columns = room.columns; columns <= most; columns++) {
      const rows = Math.ceil(titles.length / columns);
      const titleLines = compact
        ? 1
        : Math.min(2, Math.ceil((longest * letterWidth * fontScale) / cellWidth(columns)));
      const coverWidth = coverFor(columns, rows, captionHeight(compact, titleLines));
      // Slightly smaller covers are worth it when they fill an empty right side.
      const used = shelf.columns * (shelf.coverWidth + coverGap) - coverGap;
      const enough = used < width * 0.9 ? shelf.coverWidth * 0.9 : shelf.coverWidth;
      if (coverWidth > enough) shelf = { columns, coverWidth, compact, titleLines };
    }
    return shelf;
  };

  const full = best(false);
  if (full.coverWidth >= minFullCover) return full;
  const small = best(true);
  if (small.coverWidth >= minCover) return small;

  const caption = captionHeight(true, 1);
  const rows = Math.max(1, Math.floor((height + rowGap) / (minCover * heightPerWidth + caption + rowGap)));
  const coverWidth = Math.max(minCover, coverFor(most, rows, caption));
  return {
    columns: most,
    coverWidth: Math.min(coverWidth, Math.floor(cellWidth(most))),
    compact: true,
    titleLines: 1,
  };
}
