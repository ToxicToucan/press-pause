/**
 * The pages of a PDF, under each other. On the whole page the controls are above and below it, all on the
 * right where there is room beside it, or gone until a tap when a large screen is held upright.
 */

import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { Stack } from 'expo-router';
import { useEffect, useRef, useState, type Ref } from 'react';
import { AccessibilityInfo, StyleSheet, View, type ViewProps } from 'react-native';

import { findPdf } from '@/state/files/guide-files';
import { space, useTheme } from '@/theme';
import { readingRoomFor, usePageSize, useScreenInsets } from '@/theme/layout';

import type { GuideViewProps } from './guide-view';
import { NoGuide } from './no-guide';
import { PdfFinder, PdfTools } from './pdf-tools';
import { ReadingFrame } from './reading-frame';

type Pages = {
  go: (page: number) => Promise<void>;
  zoom: (isIn: boolean) => Promise<void>;
  find: (words: string) => Promise<void>;
  step: (isOn: boolean) => Promise<void>;
};
type Told<T> = (event: { nativeEvent: T }) => void;
type NativeProps = ViewProps & {
  ref?: Ref<Pages>;
  file: string;
  /** The first page is 1. */
  startPage: number;
  startWithin: number;
  onPlace: Told<{ page: number; within: number; of: number }>;
  onFind: Told<{ at: number; of: number }>;
  onTouch: () => void;
  onFail: () => void;
};
/** From modules/pdf-pages. Null where the app was built without it, such as Expo Go. */
const pdfPages = requireOptionalNativeModule<{ canFind?: boolean }>('PdfPages');
const Native = pdfPages ? requireNativeView<NativeProps>('PdfPages') : null;
/** An older Android can't look for words in a PDF, and says so. An iPhone always can. */
const canFind = pdfPages?.canFind !== false;

/** Only drawn where the app has it. */
const NativePages = Native!;

const gone = 'This PDF isn’t on this phone. Edit it and pick the file again. Your place is kept.';
/** How long the controls show at first where they go away, so the player knows of them. */
const showsMs = 2500;
const panelWidth = 264;

/** Whether the controls show. Where they can go, a tap anywhere brings them back, and VoiceOver keeps them. */
function useControls(canGo: boolean) {
  const [shows, setShows] = useState(true);
  const [stays, setStays] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setStays, () => undefined);
    const listener = AccessibilityInfo.addEventListener('screenReaderChanged', setStays);
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!canGo) return;
    const timer = setTimeout(() => setShows(false), showsMs);
    return () => clearTimeout(timer);
  }, [canGo]);
  return { shows: shows || stays || !canGo, turn: () => setShows(!shows) };
}

export function PdfView({ link, onPlace, onOutside, header }: GuideViewProps) {
  const [file, setFile] = useState<string | null>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let isGone = false;
    findPdf(link.url).then(
      (found) => isGone || setFile(found),
      () => isGone || setFile(null),
    );
    return () => {
      isGone = true;
    };
  }, [link.url]);
  if (Native && file && !failed) {
    return (
      <PdfPages file={file} link={link} onPlace={onPlace} header={header} onFail={() => setFailed(true)} />
    );
  }
  return (
    <ReadingFrame header={header}>
      {file === null && <NoGuide words={gone} />}
      {file && (
        <NoGuide
          words={failed ? 'This PDF can’t be opened here.' : 'This version of the app can’t show PDFs.'}
          label="Open in another app"
          onOutside={onOutside}
        />
      )}
    </ReadingFrame>
  );
}

type PagesProps = Pick<GuideViewProps, 'link' | 'onPlace' | 'header'> & { file: string; onFail: () => void };

function PdfPages({ file, link, header, onPlace, onFail }: PagesProps) {
  const { colors } = useTheme();
  const insets = useScreenInsets();
  const room = readingRoomFor(usePageSize());
  const [start] = useState(() => (link.place?.in === 'pdf' ? link.place : { page: 1, within: 0 }));
  const [at, setAt] = useState<{ page: number; of: number } | null>(null);
  const [finds, setFinds] = useState(false);
  const [found, setFound] = useState<{ at: number; of: number } | null>(null);
  const pages = useRef<Pages>(null);
  const isWhole = header !== undefined;
  const isAlone = isWhole && room === 'alone';
  const isBeside = isWhole && room === 'beside';
  const { shows, turn } = useControls(isAlone && !finds);
  const tell = (work: (pages: Pages) => Promise<void>) =>
    void (pages.current && work(pages.current).catch(() => undefined));
  const find = (words: string) => tell((pdf) => pdf.find(words));

  const tools = at && (
    <PdfTools
      at={at}
      onGo={(page) => tell((pdf) => pdf.go(page))}
      onZoom={(isIn) => tell((pdf) => pdf.zoom(isIn))}
      onFind={canFind && isWhole && !finds ? () => setFinds(true) : undefined}
    />
  );
  const finder = finds && (
    <PdfFinder
      found={found}
      onFind={find}
      onStep={(isOn) => tell((pdf) => pdf.step(isOn))}
      onClose={() => {
        setFinds(false);
        setFound(null);
        find('');
      }}
    />
  );
  const sheet = { backgroundColor: colors.background };
  const [left, right] = [{ paddingLeft: insets.left }, { paddingRight: insets.right }];
  const over = isAlone && styles.over;
  // The pages stay in the same spot of the tree in every layout, so opening the phone never loads them again.
  return (
    <View style={[styles.fill, isBeside && styles.beside, isWhole && sheet]}>
      {isAlone && <Stack.Screen options={{ statusBarHidden: !shows }} />}
      <View
        key="top"
        style={[
          isAlone && styles.top,
          over,
          sheet,
          !isBeside && isWhole && left,
          !isBeside && isWhole && right,
        ]}>
        {isWhole && !isBeside && shows && (
          <View style={{ paddingTop: insets.top }}>
            {header}
            {finder}
          </View>
        )}
      </View>
      <View key="pages" style={[styles.fill, isBeside && left, isWhole && room === 'phone' && [left, right]]}>
        <NativePages
          ref={pages}
          file={file}
          startPage={start.page}
          startWithin={start.within ?? 0}
          onPlace={({ nativeEvent: { page, within, of } }) => {
            setAt((now) => (now?.page === page && now.of === of ? now : { page, of }));
            onPlace({ in: 'pdf', page, of, within });
          }}
          onFind={({ nativeEvent }) => setFound(nativeEvent)}
          onTouch={() => isAlone && turn()}
          onFail={onFail}
          style={styles.fill}
        />
      </View>
      {isBeside ? (
        <View
          key="side"
          style={[
            sheet,
            right,
            { width: panelWidth + insets.right, paddingTop: insets.top, paddingBottom: insets.bottom },
          ]}>
          {header}
          {finder}
          <View style={styles.tools}>{tools}</View>
        </View>
      ) : (
        shows && (
          <View
            key="bottom"
            style={[
              styles.tools,
              sheet,
              isAlone && styles.bottom,
              over,
              isWhole && [left, right, { paddingBottom: insets.bottom + space.sm }],
            ]}>
            {tools}
          </View>
        )
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  fill: { flex: 1 },
  beside: { flexDirection: 'row' },
  over: { position: 'absolute', left: 0, right: 0, zIndex: 1 },
  top: { top: 0 },
  bottom: { bottom: 0 },
  tools: { padding: space.sm },
});
