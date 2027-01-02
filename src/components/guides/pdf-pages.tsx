/** The pages of a PDF as the phone draws them, from modules/pdf-pages. The controls around them are in pdf-view.tsx. */

import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType, Ref } from 'react';
import type { ViewProps } from 'react-native';

import type { Box } from '@/domain/files/pdf-columns';
import { canReadPdfs } from '@/state/files/pdf-words';

/** A touch on a page, as shares of its size. Page 0 is beside the pages. */
export type PageSpot = { page: number; x: number; y: number };
/** Something lit on a page. With only an edge it is a broken line around it, and `mark` is a number in its corner. */
export type PageLight = Box & { page: number; color?: string; edge?: string; mark?: string };

/** Android doesn't say where a touch was. */
const besidePages: PageSpot = { page: 0, x: 0, y: 0 };

/** What the controls can ask of the pages. */
export type PagesAsk = {
  go: (page: number) => Promise<void>;
  zoom: (isIn: boolean) => Promise<void>;
  /** Almost a screen further, or back. */
  turn: (isDown: boolean) => Promise<void>;
  find: (words: string) => Promise<void>;
  step: (isOn: boolean) => Promise<void>;
  /** Brings a part of a page into view, when it isn't already. */
  show: (page: number, box: Box) => Promise<void>;
  /** Which part of which page lies under a part of the view. All are shares. */
  under: (box: Box) => Promise<PageLight | null>;
};
export type PagesProps = Pick<ViewProps, 'style'> & {
  ref?: Ref<PagesAsk>;
  file: string;
  /** The first page is 1. */
  startPage: number;
  startWithin: number;
  onPlace: (place: { page: number; within: number; of: number }) => void;
  onFind: (found: { at: number; of: number }) => void;
  onTouch: (spot: PageSpot) => void;
  /** The player scrolls by themselves. */
  onDrag?: () => void;
  lights?: PageLight[];
  /** Two pages beside each other. */
  isSpread?: boolean;
  onFail: () => void;
};

/** From the phone everything comes wrapped. */
type Told<T> = T extends (told: infer What) => void ? (event: { nativeEvent: What }) => void : T;
type NativeProps = Omit<PagesProps, 'onPlace' | 'onFind' | 'onTouch'> & {
  onPlace: Told<PagesProps['onPlace']>;
  onFind: Told<PagesProps['onFind']>;
  onTouch: Told<PagesProps['onTouch']>;
};
const pdfPages = requireOptionalNativeModule<{ canFind?: boolean }>('PdfPages');
const Native = pdfPages ? requireNativeView<NativeProps>('PdfPages') : null;

/** An older Android can't look for words in a PDF, and says so. An iPhone always can. */
export const canFind = pdfPages?.canFind !== false;

/** Null where the app was built without it, such as Expo Go. */
export const Pages: ComponentType<PagesProps> | null =
  Native &&
  (({ onPlace, onFind, onTouch, lights, isSpread, ...props }) => (
    <Native
      {...props}
      {...(canReadPdfs && { lights, isSpread })}
      onPlace={({ nativeEvent }) => onPlace(nativeEvent)}
      onFind={({ nativeEvent }) => onFind(nativeEvent)}
      onTouch={(event) => onTouch(event?.nativeEvent?.page ? event.nativeEvent : besidePages)}
    />
  ));
