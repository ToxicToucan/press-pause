/**
 * Turns the columns of a PDF into lines to read aloud. Every word keeps its place on the page, so the light
 * can move there. From Alter Vox, so a mistake that is fixed in one belongs in the other too.
 */

import { around, bottom, middle, right, type Box, type Page, type Reading, type Row } from './pdf-columns';

/** Where a word stands. The first page is 1. */
export type Spot = Box & { page: number };
/** What is said in one go, usually a sentence. `para` is the same for all of one paragraph. */
export type PdfLine = { id: string; para: string; text: string; spots: Spot[] };

/** Two letters that belong together after a line break cut the word. */
const cutWord = /(\p{Ll})[-‐]$/u;
const join = (before: string, after: string): string =>
  cutWord.test(before) && /^\p{Ll}/u.test(after) ? before.slice(0, -1) + after : `${before} ${after}`;

/** A dot after one of these doesn't end a sentence. */
const short =
  /(?:^|[\s("“])(?:\p{Lu}|Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|vs|Fig|Figs|No|Nos|pp?|vol|ch|al|etc|approx|e\.g|i\.e|cf|a\.m|p\.m|U\.S|U\.K)\.["”’)]*$/u;
/** A line that is longer than this is cut at a comma, so a jump back never goes far. */
const longest = 320;

/** The sentences of a paragraph. */
export function sentencesOf(text: string): string[] {
  const found: string[] = [];
  let start = 0;
  const push = (end: number) => {
    const sentence = text.slice(start, end).trim();
    if (sentence) found.push(...shorter(sentence));
    start = end;
  };
  for (const { index, 0: end } of text.matchAll(/[.!?…]+["”’')\]]*\s+(?=["“‘'([]*[\p{Lu}\p{N}])/gu)) {
    const to = index + end.length;
    if (!short.test(text.slice(start, to).trimEnd())) push(to);
  }
  push(text.length);
  return found;
}

function shorter(sentence: string): string[] {
  if (sentence.length <= longest) return [sentence];
  const half = sentence.length / 2;
  // The pause nearest to the middle, or else any space there.
  const near = (pattern: RegExp) =>
    [...sentence.matchAll(pattern)]
      .map(({ index, 0: found }) => index + found.length)
      .filter((at) => at > 40 && at < sentence.length - 40)
      .sort((a, b) => Math.abs(a - half) - Math.abs(b - half))[0];
  const at = near(/[;:,—–]\s+/g) ?? near(/\s+/g);
  return at ? [...shorter(sentence.slice(0, at).trim()), ...shorter(sentence.slice(at).trim())] : [sentence];
}

type Piece = { id: string; text: string; words: { at: number; spot: Spot }[]; isHead: boolean };

const isOver = (text: string) => /[.!?:"”’)]$/.test(text);
/** A heading never goes on, and neither does a sentence that is over. */
const isOpenEnd = ({ text, isHead }: Piece) => !isHead && !isOver(text);

function add(piece: Piece, row: Row, page: number): Piece {
  const text = row.words.map((word) => word.text).join(' ');
  piece.text = piece.text ? join(piece.text, text) : text;
  let at = piece.text.length - text.length;
  for (const { text: word, x, y, w, h } of row.words) {
    piece.words.push({ at, spot: { page, x, y, w, h } });
    at += word.length + 1;
  }
  return piece;
}

/** The paragraphs of a page in the order that was picked. */
function piecesOf(page: Page, { areas, order }: Reading, number: number): Piece[] {
  const usual = middle(page.rows.map((row) => row.h));
  const pieces: Piece[] = [];
  for (const area of order) {
    let last: Row | null = null;
    for (const at of areas[area].rows) {
      const row = page.rows[at];
      const before = pieces.at(-1);
      const isHead = row.h > usual * 1.25;
      // A new paragraph starts after a gap, after a short row, with an indent, or in another size.
      const starts: boolean =
        !last ||
        row.y - bottom(last) > last.h * 0.75 ||
        row.x - areas[area].x > row.h * 0.8 ||
        Math.min(row.h, last.h) / Math.max(row.h, last.h) < 0.75 ||
        (isOver(before?.text ?? '') && last.w < areas[area].w * 0.85);
      // A sentence that isn't over goes on in the next column.
      const goesOver = !last && !!before && !isHead && isOpenEnd(before);
      if (before && (!starts || goesOver)) add(before, row, number);
      else pieces.push(add({ id: `${number}/${at}`, text: '', words: [], isHead }, row, number));
      last = row;
    }
  }
  return pieces.filter(({ text }) => /[\p{L}\p{N}]/u.test(text));
}

function linesOfPiece({ id, text, words }: Piece): PdfLine[] {
  let start = 0;
  return sentencesOf(text).map((sentence, at) => {
    const from = text.indexOf(sentence, start);
    start = from + sentence.length;
    // The last one that starts before the word does. A word that was cut stands in two rows, and gets the first.
    const spotOf = (place: number) => (words.findLast((word) => word.at <= place) ?? words[0]).spot;
    const spots = [...sentence.matchAll(/\S+/g)].map(({ index }) => spotOf(from + index));
    return { id: `${id}/${at}`, para: id, text: sentence, spots };
  });
}

/**
 * The lines of pages that come in one after the other. A paragraph that goes on overleaf is read as one, so
 * the end of a page waits for the page after it, and a line that was given never changes.
 */
export class PageLiner {
  readonly lines: PdfLine[] = [];
  private waiting: Piece | null = null;

  /** The next page. `isLast` gives the end of it too. */
  add(page: Page, reading: Reading, number: number, isLast: boolean): void {
    const pieces = piecesOf(page, reading, number);
    const [first] = pieces;
    if (this.waiting && first && !first.isHead) {
      const { text, words } = this.waiting;
      const whole = join(text, first.text);
      const shift = whole.length - first.text.length;
      this.waiting.text = whole;
      words.push(...first.words.map((word) => ({ ...word, at: word.at + shift })));
      pieces[0] = this.waiting;
      this.waiting = null;
    } else if (this.waiting && (first || isLast)) {
      pieces.unshift(this.waiting);
      this.waiting = null;
    }
    const last = pieces.at(-1);
    if (last && !isLast && isOpenEnd(last)) this.waiting = pieces.pop()!;
    this.lines.push(...pieces.flatMap(linesOfPiece));
  }
}

/** All lines of one page by itself, for making a note of them. */
export function linesOfPage(page: Page, reading: Reading, number: number): PdfLine[] {
  const liner = new PageLiner();
  liner.add(page, reading, number, true);
  return liner.lines;
}

/** One box for each row that some words stand in, for the light under them. */
export function rowsUnder(spots: readonly Spot[]): Spot[] {
  const found: Spot[] = [];
  for (const spot of spots) {
    const last = found.at(-1);
    const isSameRow =
      last && last.page === spot.page && Math.abs(last.y - spot.y) < spot.h * 0.6 && spot.x >= last.x;
    if (isSameRow) Object.assign(last, around([last, spot]));
    else found.push({ ...spot });
  }
  return found;
}

/** The line that was touched, or -1 beside the words. The gaps between two rows count too. */
export function lineAt(lines: readonly PdfLine[], page: number, x: number, y: number): number {
  return lines.findIndex(({ spots }) =>
    rowsUnder(spots).some(
      (row) =>
        row.page === page &&
        x >= row.x - 4 &&
        x <= right(row) + 4 &&
        y >= row.y - row.h * 0.25 &&
        y <= bottom(row) + row.h * 0.25,
    ),
  );
}

/** The words inside a box that was drawn, in the order of the page. A word counts when its middle is in it. */
export function wordsIn(lines: readonly PdfLine[], box: Box): string {
  const isIn = ({ x, y, w, h }: Box) =>
    x + w / 2 >= box.x && x + w / 2 <= right(box) && y + h / 2 >= box.y && y + h / 2 <= bottom(box);
  const paragraphs = new Map<string, string[]>();
  for (const { para, text, spots } of lines) {
    const words = text.split(/\s+/).filter((_, at) => isIn(spots[at]));
    if (words.length > 0) paragraphs.set(para, [...(paragraphs.get(para) ?? []), ...words]);
  }
  return [...paragraphs.values()].map((words) => words.join(' ')).join('\n\n');
}
