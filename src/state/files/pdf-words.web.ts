/** What the browser and the Windows app use in place of pdf-words.ts. A scan has no words here. */

import { pageOf, type Row } from '@/domain/files/pdf-columns';

import { drawPage, openPdf, type PDFPageProxy } from './pdf-reader.web';
import type { PdfWords } from './pdf-words';

export type { PdfWords };
export const canReadPdfs = true;
export const longestPart = 1800;

/** The words of a page. pdf.js gives pieces of a row, and each word gets its share of the width of its piece. */
async function readPage(page: PDFPageProxy) {
  const view = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent();
  const rows = new Map<number, Row['words']>();
  for (const item of items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const [, , , size, left, bottom] = item.transform as number[];
    const [x, y] = view.convertToViewportPoint(left, bottom);
    const h = Math.abs(size) || item.height;
    const letter = item.width / item.str.length;
    const words = [...item.str.matchAll(/\S+/g)].map(({ index, 0: text }) => ({
      text,
      x: x + index * letter,
      y: y - h * 0.82,
      w: text.length * letter,
      h,
    }));
    const row = [...rows.keys()].find((one) => Math.abs(one - y) < h * 0.3) ?? y;
    rows.set(row, [...(rows.get(row) ?? []), ...words]);
  }
  return pageOf(view.width, view.height, [...rows.values()]);
}

export function openWords(file: string): PdfWords {
  let opened: ReturnType<typeof openPdf> | null = null;
  // Only once its words are asked for, because most of the time a guide is only looked at.
  const open = () => (opened ??= openPdf(file));
  return {
    page: async (number) => readPage(await (await open()).getPage(number)),
    part: async (number, box) => {
      const page = await (await open()).getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const longest = Math.max(box.w * width, box.h * height);
      const scale = Math.min(4, longestPart / longest);
      const whole = document.createElement('canvas');
      await drawPage(page, whole, Math.round(width * scale));
      const part = document.createElement('canvas');
      part.width = Math.max(1, Math.round(box.w * whole.width));
      part.height = Math.max(1, Math.round(box.h * whole.height));
      part.getContext('2d')?.drawImage(whole, -box.x * whole.width, -box.y * whole.height);
      return { data: toData(part), width: part.width, height: part.height };
    },
    close: () => {
      opened?.then((pdf) => pdf.loadingTask.destroy()).catch(() => undefined);
      opened = null;
    },
  };
}

/** The picture as the journal keeps it, without the words in front that say what it is. */
const toData = (canvas: HTMLCanvasElement) => canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
