/** Picking sentences, parts of a page or a whole page of a PDF, and making a note of them. */

import { useState } from 'react';

import { readingOf, type Box } from '@/domain/files/pdf-columns';
import { lineAt, linesOfPage, rowsUnder, wordsIn, type PdfLine } from '@/domain/files/pdf-lines';
import type { Photo } from '@/domain/pictures/picture';
import type { PdfWords } from '@/state/files/pdf-words';
import { paperLight } from '@/theme/paper';

import type { PageLight, PageSpot } from './pdf-pages';

/** What a note starts with, and the spot it leads back to. */
export type MadeOfPdf = { page: number; of: number; within: number; text: string; photos: Photo[] };

/** A sentence, or a part of a page that becomes a picture. Boxes are shares of the page. */
type Pick = { page: number; box: Box } & (
  { is: 'line'; line: PdfLine; rows: Box[] } | { is: 'part'; words: string }
);

const whole: Box = { x: 0, y: 0, w: 1, h: 1 };
/** A slip of the finger isn't a box. */
const leastPart = 0.02;

const isSame = (one: Box, other: Box) => one.x === other.x && one.y === other.y && one.w === other.w;

/** The words of everything picked, in the order of the pages. Sentences of one paragraph stay together. */
function textOf(picks: readonly Pick[]): string {
  const parts: { para: string | null; text: string }[] = [];
  for (const pick of picks) {
    const last = parts.at(-1);
    if (pick.is === 'part') parts.push({ para: null, text: pick.words });
    else if (last && last.para === pick.line.para) last.text += ` ${pick.line.text}`;
    else parts.push({ para: pick.line.para, text: pick.line.text });
  }
  return parts.flatMap(({ text }) => text || []).join('\n\n');
}

/** Null where the words of a PDF can't be read. */
export function useMarks(words: PdfWords | null) {
  const [isOn, setIsOn] = useState(false);
  const [draws, setDraws] = useState(false);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [hint, setHint] = useState<string | null>(null);

  const linesOn = async (page: number) => {
    const read = await words!.page(page);
    return { read, lines: linesOfPage(read, readingOf(read), page) };
  };
  /** Puts it in, or takes it out again when it is there already. What is higher up comes first. */
  const turn = (pick: Pick) =>
    setPicks((before) => {
      const others = before.filter((one) => one.page !== pick.page || !isSame(one.box, pick.box));
      if (others.length < before.length) return others;
      return [...others, pick].sort((a, b) => a.page - b.page || orderOf(a) - orderOf(b));
    });

  async function touch({ page, x, y }: PageSpot) {
    if (page === 0) return;
    setHint(null);
    const { read, lines } = await linesOn(page);
    const at = lineAt(lines, page, x * read.width, y * read.height);
    if (at < 0) return setHint('No words there. Draw a box around it instead.');
    const rows = rowsUnder(lines[at].spots).map((row) => shareOf(row, read));
    turn({ is: 'line', page, line: lines[at], rows, box: rows[0] });
  }

  async function addPart(page: number, box: Box) {
    setDraws(false);
    setHint(null);
    // Without words it is still a picture.
    const found = await linesOn(page).catch(() => null);
    const part = found && {
      x: box.x * found.read.width,
      y: box.y * found.read.height,
      w: box.w * found.read.width,
      h: box.h * found.read.height,
    };
    turn({ is: 'part', page, box, words: part ? wordsIn(found.lines, part) : '' });
  }

  const close = () => {
    setIsOn(false);
    setDraws(false);
    setPicks([]);
    setHint(null);
  };

  return {
    isOn,
    draws,
    hint,
    count: picks.length,
    open: () => setIsOn(true),
    close,
    draw: () => setDraws(!draws),
    touch,
    /** A box that was drawn. Null when it lies beside the pages. */
    drawn: async (part: PageLight | null) => {
      if (!part || part.w < leastPart || part.h < leastPart / 2)
        return setHint('Drag over the part you want.');
      const { page, x, y, w, h } = part;
      await addPart(page, { x, y, w, h });
    },
    /** All of a page, as a picture. Its words would make a very long note. */
    addPage: (page: number) => turn({ is: 'part', page, box: whole, words: '' }),
    lights: picks.flatMap(({ page, ...pick }): PageLight[] =>
      pick.is === 'line'
        ? pick.rows.map((row) => ({ page, ...row, color: paperLight.pick }))
        : [{ page, ...pick.box, color: paperLight.pick, edge: paperLight.edge }],
    ),
    /** Everything for the form. The pictures are only made now. */
    finish: async (of: number): Promise<MadeOfPdf> => {
      const photos: Photo[] = [];
      for (const { is, page, box } of picks) if (is === 'part') photos.push(await words!.part(page, box));
      const [{ page, box }] = picks;
      return { page, of, within: Math.max(0, box.y - 0.05), text: textOf(picks), photos };
    },
  };
}

/** Sentences go by where they start in the file, which also follows the columns, and boxes by their height. */
const orderOf = (pick: Pick) =>
  pick.is === 'line'
    ? Number(pick.line.id.split('/')[1]) + Number(pick.line.id.split('/')[2]) / 1000
    : pick.box.y;

/** A place on a page as shares of its size. */
export const shareOf = (box: Box, { width, height }: { width: number; height: number }): Box => ({
  x: box.x / width,
  y: box.y / height,
  w: box.w / width,
  h: box.h / height,
});
