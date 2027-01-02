/**
 * The columns on a page of a PDF: finds them and guesses in which order they are read. From Alter Vox, so a
 * mistake that is fixed in one belongs in the other too.
 */

export type Box = { x: number; y: number; w: number; h: number };
/** A row of words as it stands on the page. */
export type Row = Box & { words: (Box & { text: string })[] };
export type Page = { width: number; height: number; rows: Row[] };
/** A page from the words a reader found on it, row by row. */
export const pageOf = (width: number, height: number, rows: Row['words'][]): Page => ({
  width,
  height,
  rows: splitRows(
    rows.map((words) => ({ x: 0, y: 0, w: 0, h: Math.max(...words.map(({ h }) => h)), words })),
  ),
});
/** A column or another block of rows. `rows` are numbers into the page's rows. */
export type Area = Box & { rows: number[] };
/** What was found on a page and in which order it is read. What isn't in `order` is skipped. */
export type Reading = { areas: Area[]; order: number[] };
export const right = (box: Box) => box.x + box.w;
export const bottom = (box: Box) => box.y + box.h;
const shared = (a: Box, b: Box) => Math.min(right(a), right(b)) - Math.max(a.x, b.x);

export function around(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return { x, y, w: Math.max(...boxes.map(right)) - x, h: Math.max(...boxes.map(bottom)) - y };
}

export const middle = (numbers: number[]) =>
  [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? 0;

/**
 * Cuts rows that run across a gap between columns. A PDF often gives the left and the right column of one
 * height as a single row.
 */
export function splitRows(rows: Row[]): Row[] {
  return rows.flatMap((row) => {
    const parts: Row['words'][] = [];
    for (const word of [...row.words].sort((a, b) => a.x - b.x)) {
      const last = parts.at(-1)?.at(-1);
      // No space between two words is wider than one and a half times their height.
      if (last && word.x - right(last) < row.h * 1.5) parts.at(-1)!.push(word);
      else parts.push([word]);
    }
    return parts.map((words) => ({ ...around(words), words }));
  });
}

/** Puts a row back together that came in parts. Apple's PDFKit now and then gives half a row and then the rest. */
export function mendRows(rows: Row[]): Row[] {
  const mended: Row[] = [];
  for (const row of [...rows].sort((a, b) => a.x - b.x)) {
    const at = mended.findIndex((one) => {
      const gap = row.x - right(one);
      const height = Math.max(one.h, row.h);
      const beside = Math.min(bottom(one), bottom(row)) - Math.max(one.y, row.y);
      // No further away than the next word. A gap between columns is wider.
      return beside > height * 0.7 && gap < height * 0.7 && gap > -height * 0.5;
    });
    if (at < 0) {
      mended.push(row);
      continue;
    }
    const { words, h, ...before } = mended[at];
    const [last, first] = [words.at(-1)!, row.words[0]];
    // The cut can also be inside a word.
    const isOneWord = first.x - right(last) < h * 0.08;
    const joined = isOneWord
      ? [
          ...words.slice(0, -1),
          { ...around([last, first]), text: last.text + first.text },
          ...row.words.slice(1),
        ]
      : [...words, ...row.words];
    mended[at] = { ...around([{ ...before, h }, row]), words: joined };
  }
  return mended.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Puts rows that stand under each other into blocks. */
export function areasOf(rows: Row[]): Area[] {
  const areas: number[][] = [];
  const order = rows
    .map((_, number) => number)
    .sort((a, b) => rows[a].y - rows[b].y || rows[a].x - rows[b].x);
  for (const number of order) {
    const row = rows[number];
    const home = areas
      .filter((area) => {
        const last = rows[area.at(-1)!];
        const gap = row.y - bottom(last);
        const size = Math.max(row.h, last.h);
        const all = around(area.map((one) => rows[one]));
        const isSameSize = Math.min(row.h, last.h) / size > 0.62;
        // Under it, about as large, and not much wider: a heading over two columns is a block of its own.
        return (
          gap < size * 1.3 &&
          gap > -size * 0.6 &&
          isSameSize &&
          shared(row, all) > Math.min(row.w, all.w) * 0.5 &&
          (row.w < all.w * 1.35 || area.length === 1)
        );
      })
      .sort(
        (a, b) =>
          shared(row, around(b.map((one) => rows[one]))) - shared(row, around(a.map((one) => rows[one]))),
      )[0];
    if (home) home.push(number);
    else areas.push([number]);
  }
  return joinParagraphs(areas.map((area) => ({ ...around(area.map((one) => rows[one])), rows: area })));
}

/** Paragraphs of one column belong together, so they need one tap and not ten. */
function joinParagraphs(areas: Area[]): Area[] {
  const left = [...areas].sort((a, b) => a.y - b.y);
  for (let at = 0; at < left.length; at++) {
    for (let other = at + 1; other < left.length; other++) {
      const [above, below] = [left[at], left[other]];
      const isAligned =
        Math.abs(above.x - below.x) < 14 && Math.abs(right(above) - right(below)) < above.w * 0.35;
      const gap = below.y - bottom(above);
      const between = left.some(
        (one) =>
          one !== above && one !== below && shared(one, above) > 8 && one.y > above.y && one.y < below.y,
      );
      const rowHeight = above.h / above.rows.length;
      if (!isAligned || between || gap > rowHeight * 2.4 || above.rows.length + below.rows.length < 3)
        continue;
      left[at] = { ...around([above, below]), rows: [...above.rows, ...below.rows] };
      left.splice(other, 1);
      other = at;
    }
  }
  return left;
}

/** Small things at the very top and bottom, such as page numbers. */
const isEdge = (area: Area, page: Page) =>
  area.rows.length === 1 && (bottom(area) < page.height * 0.08 || area.y > page.height * 0.92);

/** A column is read before another when it is above it, or to its left with nothing across both in between. */
export function guessOrder(areas: Area[], page: Page): number[] {
  const wanted = areas.map((_, number) => number).filter((number) => !isEdge(areas[number], page));
  const isBefore = (one: number, two: number) => {
    const [a, b] = [areas[one], areas[two]];
    if (shared(a, b) > 8) return a.y < b.y;
    const isCut = wanted.some((number) => {
      const c = areas[number];
      return (
        number !== one && number !== two && shared(c, a) > 8 && shared(c, b) > 8 && c.y > b.y && c.y < a.y
      );
    });
    return a.x < b.x && !isCut;
  };
  const found: number[] = [];
  const left = [...wanted];
  while (left.length > 0) {
    const next = left.find((one) => !left.some((other) => other !== one && isBefore(other, one))) ?? left[0];
    found.push(next);
    left.splice(left.indexOf(next), 1);
  }
  return found;
}

export function readingOf(page: Page): Reading {
  const areas = areasOf(page.rows);
  return { areas, order: guessOrder(areas, page) };
}

/** True when nothing stands beside something else, so there is only one way to read it. */
export function isPlain({ areas, order }: Reading): boolean {
  const read = order.map((number) => areas[number]);
  return !read.some((a, at) =>
    read.some(
      (b, other) =>
        other > at && shared(a, b) <= 8 && Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y) > 0,
    ),
  );
}

/** The column that was touched, the smallest one when they overlap, or -1 beside them. */
export function areaAt(areas: readonly Area[], x: number, y: number): number {
  const isIn = (area: Box) =>
    x >= area.x - 6 && x <= right(area) + 6 && y >= area.y - 6 && y <= bottom(area) + 6;
  const under = areas.flatMap((area, at) => (isIn(area) ? [{ at, size: area.w * area.h }] : []));
  return under.sort((a, b) => a.size - b.size)[0]?.at ?? -1;
}
