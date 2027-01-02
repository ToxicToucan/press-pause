/**
 * The words of a PDF with their places, and pictures of parts of it, for making notes and for Listen. The
 * browser and the Windows app have pdf-words.web.ts.
 */

import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';

import { pageOf, type Box, type Page, type Row } from '@/domain/files/pdf-columns';
import type { Photo } from '@/domain/pictures/picture';
import { readSharedPicture } from '@/state/pictures/photos';

declare class PdfPages extends NativeModule {
  words?: (file: string, page: number) => Promise<{ width: number; height: number; rows: Row['words'][] }>;
  piece?: (file: string, page: number, box: Box, to: string) => Promise<void>;
}
const pages = requireOptionalNativeModule<PdfPages>('PdfPages');

/** False on Android so far. Everything that needs the words of a PDF stays out of sight then. */
export const canReadPdfs = typeof pages?.words === 'function';

/** A page that is made into a picture has small words, so it may be larger than other photos. */
export const longestPart = 1800;

/** One PDF that is being read. The first page is 1, and a part is given as shares of its page. */
export type PdfWords = {
  page: (number: number) => Promise<Page>;
  part: (number: number, box: Box) => Promise<Photo>;
  close: () => void;
};

export function openWords(file: string): PdfWords {
  const read = new Map<number, Promise<Page>>();
  return {
    page: (number) => {
      const known = read.get(number);
      if (known) return known;
      const page = pages!.words!(file, number).then(({ width, height, rows }) => pageOf(width, height, rows));
      read.set(number, page);
      // One that failed is read again when it is asked for again.
      page.catch(() => read.delete(number));
      return page;
    },
    part: async (number, box) => {
      const picture = new File(Paths.cache, `part-${Date.now()}.jpg`);
      try {
        await pages!.piece!(file, number, box, picture.uri);
        return await readSharedPicture(picture.uri, longestPart);
      } finally {
        if (picture.exists) picture.delete();
      }
    },
    close: () => read.clear(),
  };
}
