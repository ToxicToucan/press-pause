/** The pages of a PDF as the phone draws them, from modules/pdf-pages. The controls around them are in pdf-view.tsx. */

import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType, Ref } from 'react';
import type { ViewProps } from 'react-native';

/** What the controls can ask of the pages. */
export type PagesAsk = {
  go: (page: number) => Promise<void>;
  zoom: (isIn: boolean) => Promise<void>;
  /** Almost a screen further, or back. */
  turn: (isDown: boolean) => Promise<void>;
  find: (words: string) => Promise<void>;
  step: (isOn: boolean) => Promise<void>;
};
export type PagesProps = Pick<ViewProps, 'style'> & {
  ref?: Ref<PagesAsk>;
  file: string;
  /** The first page is 1. */
  startPage: number;
  startWithin: number;
  onPlace: (place: { page: number; within: number; of: number }) => void;
  onFind: (found: { at: number; of: number }) => void;
  onTouch: () => void;
  onFail: () => void;
};

/** From the phone everything comes wrapped. */
type Told<T> = T extends (told: infer What) => void ? (event: { nativeEvent: What }) => void : T;
type NativeProps = Omit<PagesProps, 'onPlace' | 'onFind'> & {
  onPlace: Told<PagesProps['onPlace']>;
  onFind: Told<PagesProps['onFind']>;
};
const pdfPages = requireOptionalNativeModule<{ canFind?: boolean }>('PdfPages');
const Native = pdfPages ? requireNativeView<NativeProps>('PdfPages') : null;

/** An older Android can't look for words in a PDF, and says so. An iPhone always can. */
export const canFind = pdfPages?.canFind !== false;

/** Null where the app was built without it, such as Expo Go. */
export const Pages: ComponentType<PagesProps> | null =
  Native &&
  (({ onPlace, onFind, ...props }) => (
    <Native
      {...props}
      onPlace={({ nativeEvent }) => onPlace(nativeEvent)}
      onFind={({ nativeEvent }) => onFind(nativeEvent)}
    />
  ));
