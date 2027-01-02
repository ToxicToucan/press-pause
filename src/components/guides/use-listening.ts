/**
 * Reading a PDF aloud from the page that is open. The light goes along on the page itself, and the page goes
 * along with the light. A page with several columns asks for their order first, as in Alter Vox.
 */

import { useEffect, useRef, useState } from 'react';

import { useReadAloud } from '@/components/listen/read-aloud';
import {
  areaAt,
  guessOrder,
  isPlain,
  readingOf,
  type Box,
  type Page,
  type Reading,
} from '@/domain/files/pdf-columns';
import { lineAt, PageLiner, rowsUnder, type PdfLine } from '@/domain/files/pdf-lines';
import type { PdfWords } from '@/state/files/pdf-words';
import { useLitWord } from '@/state/listen/lit-word';
import { lockScreenTitles } from '@/state/listen/lock-screen';
import { paperLight } from '@/theme/paper';

import type { PageLight, PageSpot } from './pdf-pages';
import { shareOf } from './use-marks';

/** So many pages are ready before the voice gets there. */
const ahead = 2;
/** A cover and a few pictures can come before the first words. */
const mostEmpty = 5;
const noWords = 'No words were found here. Go to a page with text and try again.';
const noPage = 'That page couldn’t be read. Try again.';

/** A page and how it is read. */
type Read = { page: Page; reading: Reading };
type Book = {
  liner: PageLiner;
  lines: PdfLine[];
  /** The last page whose lines are in. */
  to: number;
  pages: Map<number, Read>;
};
type Choosing = { number: number; read: Read };

/** A heading has no dot, and the voice would run on into the text. */
const ending = (text: string) => (/[\p{L}\p{N}]$/u.test(text) ? `${text}.` : text);

export function useListening(words: PdfWords | null, of: number, show: (page: number, box: Box) => void) {
  const [book, setBook] = useState<Book | null>(null);
  const [choosing, setChoosing] = useState<Choosing | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [isLooking, setIsLooking] = useState(false);
  const [follows, setFollows] = useState(true);
  /** Goes up with each start and stop, so a page that was read for an old one is left out. */
  const turn = useRef(0);
  const starts = useRef(false);
  /** The order the player gave the columns. It is forgotten when the guide closes. */
  const chosen = useRef(new Map<number, Reading>());

  const isAll = book !== null && book.to >= of;
  const statements = (book?.lines ?? []).map(({ id, text }) => ({ id, text: ending(text), source: null }));
  const reader = useReadAloud(statements, false, lockScreenTitles.page, isAll ? 'all' : 'coming');
  const line = reader.isOn ? book?.lines[Math.min(reader.index, book.lines.length - 1)] : undefined;
  const word = useLitWord(reader.isOn);

  const begin = (number: number, read: Read) => {
    turn.current++;
    chosen.current.set(number, read.reading);
    const liner = new PageLiner();
    liner.add(read.page, read.reading, number, number >= of);
    starts.current = true;
    setChoosing(null);
    setFollows(true);
    setBook({ liner, lines: [...liner.lines], to: number, pages: new Map([[number, read]]) });
  };

  /** Looks for the first page with words from here on, and asks for the order when it has columns. */
  async function listen(from: number) {
    if (!words) return;
    const mine = ++turn.current;
    setHint(null);
    setIsLooking(true);
    try {
      for (let number = from; number <= Math.min(of, from + mostEmpty); number++) {
        const page = await words.page(number);
        if (mine !== turn.current) return;
        if (page.rows.length === 0) continue;
        const known = chosen.current.get(number);
        const reading = known ?? readingOf(page);
        if (known || isPlain(reading)) begin(number, { page, reading });
        else setChoosing({ number, read: { page, reading: { ...reading, order: [] } } });
        return;
      }
      setHint(noWords);
    } catch {
      if (mine === turn.current) setHint(noPage);
    } finally {
      setIsLooking(false);
    }
  }

  // The voice starts once its first lines are there.
  const { listen: start, isOn } = reader;
  const hasLines = statements.length > 0;
  useEffect(() => {
    if (!starts.current || !hasLines) return;
    starts.current = false;
    start();
  });

  // The pages after this one, one at a time, always a little ahead of the voice.
  const nowOn = line?.spots[0].page ?? 0;
  const wantsNext =
    book !== null &&
    !isAll &&
    (!hasLines || book.to < nowOn + ahead || reader.index >= book.lines.length - 1);
  useEffect(() => {
    if (!wantsNext || !book || !words) return;
    const mine = turn.current;
    const number = book.to + 1;
    const add = (read: Read | null) => {
      if (mine !== turn.current) return;
      const nothing: Read = { page: { width: 1, height: 1, rows: [] }, reading: { areas: [], order: [] } };
      const { page, reading } = read ?? nothing;
      book.liner.add(page, reading, number, number >= of);
      const pages = new Map(book.pages).set(number, { page, reading });
      setBook({ ...book, lines: [...book.liner.lines], to: number, pages });
    };
    words.page(number).then(
      (page) => add({ page, reading: chosen.current.get(number) ?? readingOf(page) }),
      // One page that can't be read doesn't end the book.
      () => add(null),
    );
  }, [wantsNext, book, words, of]);

  /** The rows of the line on their page. */
  const rows = line
    ? rowsUnder(line.spots).flatMap((row) => {
        const page = book?.pages.get(row.page)?.page;
        return page ? [{ page: row.page, ...shareOf(row, page) }] : [];
      })
    : [];
  const lit = line && word !== null ? line.spots[word] : undefined;
  const litPage = lit && book?.pages.get(lit.page)?.page;
  const lineId = line?.id;
  const pageNow = book?.pages.get(nowOn)?.page;
  const goToVoice = () => {
    const [first] = rows;
    if (first) show(first.page, first);
  };
  useEffect(() => {
    if (follows && lineId) goToVoice();
    // Only when the voice comes to another line. The light moves more often.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follows, lineId]);

  const stop = () => {
    turn.current++;
    starts.current = false;
    reader.stop();
    setBook(null);
    setChoosing(null);
    setIsLooking(false);
  };
  const order = (next: number[]) =>
    setChoosing(
      (now) => now && { ...now, read: { ...now.read, reading: { ...now.read.reading, order: next } } },
    );
  const { areas, order: picked } = choosing?.read.reading ?? { areas: [], order: [] };

  return {
    /** With a stop of its own, which also puts the light out. */
    reader: { ...reader, stop },
    isOn,
    isLooking,
    hint,
    listen,
    /** False once the player scrolled away by themselves. */
    follows,
    drag: () => isOn && setFollows(false),
    follow: () => {
      setFollows(true);
      goToVoice();
    },
    /** True when a line was touched, and the voice is there now. */
    touch: ({ page, x, y }: PageSpot): boolean => {
      const size = book?.pages.get(page)?.page;
      const at = book && size ? lineAt(book.lines, page, x * size.width, y * size.height) : -1;
      if (at < 0) return false;
      setFollows(true);
      reader.playFrom(at);
      return true;
    },
    /** Asks for the order again, for the page the voice is on. Null when it has one column. */
    reorder:
      pageNow && !isPlain(readingOf(pageNow))
        ? () => {
            const read = book!.pages.get(nowOn)!;
            stop();
            setChoosing({ number: nowOn, read });
          }
        : null,
    choosing: choosing && {
      number: choosing.number,
      count: picked.length,
      touch: ({ page, x, y }: PageSpot) => {
        const { width, height } = choosing.read.page;
        const at = page === choosing.number ? areaAt(areas, x * width, y * height) : -1;
        if (at >= 0) order(picked.includes(at) ? picked.filter((one) => one !== at) : [...picked, at]);
      },
      guess: () => order(guessOrder(areas, choosing.read.page)),
      clear: () => order([]),
      listen: () => begin(choosing.number, choosing.read),
      close: stop,
    },
    lights: [
      ...areas.map((area, at): PageLight => {
        const place = picked.indexOf(at);
        return {
          page: choosing!.number,
          ...shareOf(area, choosing!.read.page),
          edge: paperLight.edge,
          ...(place >= 0 && { color: paperLight.pick, mark: String(place + 1) }),
        };
      }),
      ...rows.map((row): PageLight => ({ ...row, color: paperLight.line })),
      ...(lit && litPage ? [{ page: lit.page, ...shareOf(lit, litPage), color: paperLight.word }] : []),
    ],
  };
}
