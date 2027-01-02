/** The pages of a PDF in the browser and the Windows app, drawn with pdf.js. Only those near the view are drawn. */

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';

import { clamp } from '@/domain/basics/clamp';
import { findOnPage, type PdfPiece, type PdfSpot } from '@/domain/files/pdf-words';
import { drawPage, openPdf, type PDFDocumentProxy, type PDFPageProxy } from '@/state/files/pdf-reader.web';
import { space, useTheme } from '@/theme';

import type { PageLight, PageSpot, PagesProps } from './pdf-pages';
import { turnShare } from './site-script';

type Sheet = { page: PDFPageProxy; /** How high it is for its width. */ shape: number };
type Found = { sheet: number; spots: PdfSpot[] };

const gap = space.sm;
const zooms = { least: 0.5, most: 5, step: 1.25 };

/**
 * The words on a page and where they stand, as shares of its size. A PDF counts from the bottom left and a
 * screen from the top left, so every place is turned around.
 */
async function piecesOf(page: PDFPageProxy): Promise<PdfPiece[]> {
  const view = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent();
  return items.flatMap((item) => {
    if (!('str' in item) || !item.str) return [];
    const [, , , , left, bottom] = item.transform as number[];
    const [x, y] = view.convertToViewportPoint(left, bottom);
    const height = item.height || 10;
    return [
      {
        text: item.str,
        x: x / view.width,
        y: (y - height) / view.height,
        width: item.width / view.width,
        height: (height * 1.2) / view.height,
      },
    ];
  });
}

export const canFind = true;

/**
 * All pages of a PDF under each other. A manual can have hundreds, so only those near the player are really
 * drawn, and the others are empty sheets of the right size.
 */
export function Pages({
  file,
  startPage,
  startWithin,
  lights = [],
  isSpread = false,
  onPlace,
  onFind,
  onFail,
  onTouch,
  onDrag,
  ref,
}: PagesProps) {
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [near, setNear] = useState<[number, number]>([0, 0]);
  const [found, setFound] = useState<Found[]>([]);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  /** Where the player is. The pages go back there whenever their size changes. */
  const place = useRef({ page: startPage, within: startWithin });
  const search = useRef(0);
  const { colors } = useTheme();

  useEffect(() => {
    let isGone = false;
    let pdf: PDFDocumentProxy | undefined;
    (async () => {
      pdf = await openPdf(file);
      const { numPages } = pdf;
      const pages = await Promise.all(
        Array.from({ length: numPages }, (_, index) => pdf!.getPage(index + 1)),
      );
      if (isGone) return;
      setSheets(
        pages.map((page) => {
          const view = page.getViewport({ scale: 1 });
          return { page, shape: view.height / view.width };
        }),
      );
    })().catch(() => isGone || onFail());
    return () => {
      isGone = true;
      void pdf?.loadingTask.destroy();
    };
    // `onFail` is a new function each time, and the file is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([{ contentRect }]) => {
      // Under another page it has no room at all, and keeps what it had.
      if (contentRect.width > 0) setWidth(contentRect.width);
    });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  // Where every sheet begins, counted from the top. The whole of the scrolling below rests on these
  // numbers.
  const wide = (Math.max(0, width - gap * (isSpread ? 3 : 2)) / (isSpread ? 2 : 1)) * zoom;
  const tops: number[] = [];
  let whole: number = gap;
  // Like in a book, the cover is by itself on the right, and pages 2 and 3 are the first that lie together.
  const isRight = (index: number) => isSpread && index % 2 === 0;
  for (const [index, { shape }] of (sheets ?? []).entries()) {
    const isSecond = isRight(index) && index > 0;
    if (isSecond) {
      tops.push(tops[index - 1]);
      whole = Math.max(whole, tops[index] + wide * shape + gap);
    } else {
      tops.push(whole);
      whole += wide * shape + gap;
    }
  }

  // Works out which page the player is on, which ones to draw, and tells the app so it can keep the place.
  function look() {
    if (!box.current || !sheets || wide === 0) return;
    const { scrollTop, clientHeight } = box.current;
    const after = tops.findIndex((top) => top > scrollTop + 1);
    const lowest = Math.max(0, (after < 0 ? tops.length : after) - 1);
    // Of two beside each other it is the left one.
    const now = isRight(lowest) && lowest > 0 ? lowest - 1 : lowest;
    const past = tops.findIndex((top) => top > scrollTop + clientHeight);
    const last = (past < 0 ? tops.length : past) - 1;
    setNear((before) => (before[0] === now - 1 && before[1] === last + 1 ? before : [now - 1, last + 1]));
    const within = Math.max(-1, Math.min(1, (scrollTop - tops[now]) / (wide * sheets[now].shape)));
    place.current = { page: now + 1, within };
    onPlace({ page: now + 1, within, of: sheets.length });
  }
  // The other way round: scrolls to a page, and to how far down it the player was.
  function goTo({ page, within }: { page: number; within: number }) {
    if (!box.current || !sheets || wide === 0) return;
    const index = Math.min(sheets.length, Math.max(1, page)) - 1;
    box.current.scrollTop = tops[index] + within * wide * sheets[index].shape;
    look();
  }
  useLayoutEffect(() => {
    goTo(place.current);
    if (box.current) box.current.scrollLeft = (box.current.scrollWidth - box.current.clientWidth) / 2;
    // Only when their size changes. Anything else would move the page under the player.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheets, wide, isSpread]);

  function show(spot: Found | undefined) {
    if (!spot || !box.current || !sheets) return;
    const height = wide * sheets[spot.sheet].shape;
    box.current.scrollTop = tops[spot.sheet] + spot.spots[0].y * height - box.current.clientHeight / 3;
  }
  /** The page under a spot of the screen, and where on it that is. */
  function spotAt(x: number, y: number): PageSpot {
    const under = document
      .elementsFromPoint(x, y)
      .find((one) => one instanceof HTMLElement && one.dataset.page);
    if (!under) return { page: 0, x: 0, y: 0 };
    const place = under.getBoundingClientRect();
    return {
      page: Number((under as HTMLElement).dataset.page),
      x: (x - place.left) / place.width,
      y: (y - place.top) / place.height,
    };
  }
  useImperativeHandle(ref, () => ({
    show: async (page, part) => {
      if (!box.current || !sheets) return;
      const { scrollTop, clientHeight } = box.current;
      const height = wide * sheets[page - 1].shape;
      const top = tops[page - 1] + part.y * height;
      const isWell =
        top > scrollTop + clientHeight * 0.12 && top + part.h * height < scrollTop + clientHeight * 0.7;
      if (!isWell) box.current.scrollTo({ top: top - clientHeight * 0.3, behavior: 'smooth' });
    },
    under: async ({ x, y, w, h }) => {
      const room = box.current?.getBoundingClientRect();
      if (!room) return null;
      const { page } = spotAt(room.left + (x + w / 2) * room.width, room.top + (y + h / 2) * room.height);
      const sheet = box.current?.querySelector(`[data-page="${page}"]`)?.getBoundingClientRect();
      if (!sheet) return null;
      const [left, right] = [x, x + w].map((at) =>
        clamp((room.left + at * room.width - sheet.left) / sheet.width, 0, 1),
      );
      const [top, bottom] = [y, y + h].map((at) =>
        clamp((room.top + at * room.height - sheet.top) / sheet.height, 0, 1),
      );
      return { page, x: left, y: top, w: right - left, h: bottom - top };
    },
    go: async (page) => goTo({ page, within: 0 }),
    turn: async (isDown) => {
      const room = box.current?.clientHeight ?? 0;
      box.current?.scrollBy({ top: room * turnShare * (isDown ? 1 : -1), behavior: 'smooth' });
    },
    zoom: async (isIn) =>
      setZoom((now) =>
        Math.min(zooms.most, Math.max(zooms.least, isIn ? now * zooms.step : now / zooms.step)),
      ),
    find: async (words) => {
      // Searching a long PDF takes a while. When the player types on, the older search notices it isn't the
      // newest and stops.
      const turn = ++search.current;
      setFound([]);
      setAt(0);
      if (!words || !sheets) return;
      const all: Found[] = [];
      for (const [sheet, { page }] of sheets.entries()) {
        const spots = findOnPage(await piecesOf(page), words);
        if (turn !== search.current) return;
        all.push(...spots.map((one) => ({ sheet, spots: one })));
      }
      // The first one from here on.
      const first = Math.max(
        0,
        all.findIndex(({ sheet }) => sheet >= place.current.page - 1),
      );
      setFound(all);
      setAt(first);
      onFind({ at: all.length ? first + 1 : 0, of: all.length });
      show(all[first]);
    },
    step: async (isOn) => {
      if (found.length === 0) return;
      const next = (at + (isOn ? 1 : found.length - 1)) % found.length;
      setAt(next);
      onFind({ at: next + 1, of: found.length });
      show(found[next]);
    },
  }));

  return (
    <div
      ref={box}
      tabIndex={0}
      aria-label="Pages of the PDF"
      onScroll={look}
      onClick={({ clientX, clientY }) => onTouch(spotAt(clientX, clientY))}
      onWheel={onDrag}
      onTouchMove={onDrag}
      style={styles.box}>
      <div
        style={{
          position: 'relative',
          width: isSpread ? wide * 2 + gap * 3 : wide + gap * 2,
          height: whole,
          margin: '0 auto',
        }}>
        {sheets?.map(({ page, shape }, index) => (
          <div
            key={index}
            data-page={index + 1}
            style={{
              ...styles.sheet,
              top: tops[index],
              left: isRight(index) ? wide + gap * 2 : gap,
              width: wide,
              height: wide * shape,
            }}>
            {index >= near[0] && index <= near[1] && <Drawn page={page} wide={wide} />}
            {lights.map((light, one) => light.page === index + 1 && <Lit key={one} light={light} />)}
            {found.map(
              ({ sheet, spots }, one) =>
                sheet === index &&
                spots.map((spot, part) => (
                  <div
                    key={`${one}/${part}`}
                    style={{
                      ...styles.spot,
                      left: `${spot.x * 100}%`,
                      top: `${spot.y * 100}%`,
                      width: `${spot.width * 100}%`,
                      height: `${spot.height * 100}%`,
                      background: colors.accent,
                      opacity: one === at ? 0.5 : 0.2,
                    }}
                  />
                )),
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Something lit on a page. */
function Lit({ light: { x, y, w, h, color, edge, mark } }: { light: PageLight }) {
  return (
    <div
      style={{
        ...styles.spot,
        boxSizing: 'border-box',
        left: `${x * 100}%`,
        top: `${y * 100}%`,
        width: `${w * 100}%`,
        height: `${h * 100}%`,
        background: color,
        border: edge && `2px ${color ? 'solid' : 'dashed'} ${edge}`,
      }}>
      {mark && <div style={{ ...styles.mark, background: edge }}>{mark}</div>}
    </div>
  );
}

/** One page, drawn as sharp as the screen is. */
function Drawn({ page, wide }: { page: PDFPageProxy; wide: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const stop = new AbortController();
    const fresh = document.createElement('canvas');
    // Drawn aside first, so a new size doesn't blink.
    const timer = setTimeout(() => {
      drawPage(page, fresh, Math.min(4000, wide * window.devicePixelRatio), stop.signal).then(
        () => {
          const shown = canvas.current;
          if (!shown || stop.signal.aborted) return;
          shown.width = fresh.width;
          shown.height = fresh.height;
          shown.getContext('2d')?.drawImage(fresh, 0, 0);
        },
        () => undefined,
      );
    }, 60);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [page, wide]);
  return <canvas ref={canvas} style={{ width: '100%', height: '100%', display: 'block' }} />;
}

const styles = {
  box: { flex: 1, overflow: 'auto', minHeight: 0, outline: 'none' },
  sheet: { position: 'absolute', background: '#ffffff' },
  mark: {
    width: 28,
    lineHeight: '28px',
    textAlign: 'center',
    font: 'bold 18px sans-serif',
    color: '#ffffff',
  },
  spot: { position: 'absolute', pointerEvents: 'none', mixBlendMode: 'multiply' },
} as const;
